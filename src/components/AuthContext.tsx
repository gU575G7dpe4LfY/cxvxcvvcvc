import React, { createContext, useContext, useState, useEffect, ReactNode } from 'react';
import { supabase, type Profile, type User } from '../lib/supabase';
import type { AuthError } from '@supabase/supabase-js';


interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  login: (email: string, password: string) => Promise<boolean>;
  register: (email: string, username: string, password: string) => Promise<boolean>;
  logout: () => void;
  updateProfile: (data: Partial<User>) => Promise<boolean>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (context === undefined) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

interface AuthProviderProps {
  children: ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(false); // Ne pas démarrer en loading

  // Fonction pour convertir un profil Supabase en User
  const profileToUser = (profile: Profile): User => ({
    id: profile.id,
    email: profile.email,
    username: profile.username,
    createdAt: profile.created_at,
    avatar: profile.avatar_url
  });

  // Vérifier la session au chargement
  useEffect(() => {
    let mounted = true;
    
    // Récupérer la session actuelle
    supabase.auth.getSession().then(({ data: { session } }) => {
      if (!mounted) return;
      
      if (session?.user) {
        // Récupérer le profil de l'utilisateur avec gestion d'erreur
        supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single()
          .then(({ data: profile, error }) => {
            if (!mounted) return;
            if (error) {
              console.log('Erreur lors de la récupération du profil:', error);
              // Si le profil n'existe pas encore, on peut essayer de le créer
              if (error.code === 'PGRST116') {
                console.log('Profil non trouvé, il sera créé automatiquement');
              }
            } else if (profile) {
              setUser(profileToUser(profile));
            }
          });
      }
    });

    // Écouter les changements d'authentification
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(async (event, session) => {
      console.log('Auth state change:', event, session?.user?.id);
      
      if ((event === 'SIGNED_IN' || event === 'TOKEN_REFRESHED') && session?.user) {
        // Récupérer le profil de l'utilisateur connecté
        const { data: profile, error } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', session.user.id)
          .single();
        
        if (error) {
          console.log('Erreur profil lors de la connexion:', error);
          // Attendre un peu que le trigger crée le profil
          setTimeout(async () => {
            if (!mounted) return;
            const { data: retryProfile } = await supabase
              .from('profiles')
              .select('*')
              .eq('id', session.user.id)
              .single();
            
            if (retryProfile) {
              setUser(profileToUser(retryProfile));
            }
          }, 1000);
        } else if (profile) {
          setUser(profileToUser(profile));
        }
      } else if (event === 'SIGNED_OUT') {
        setUser(null);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    }
  }, []);

  const login = async (email: string, password: string): Promise<boolean> => {
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });

      if (error) {
        console.error('Erreur de connexion:', error.message);
        return false;
      }

      if (data.user) {
        // Le profil sera récupéré automatiquement via onAuthStateChange
        return true;
      }

      return false;
    } catch (error) {
      console.error('Erreur de connexion:', error);
      return false;
    }
  };

  const register = async (email: string, username: string, password: string): Promise<boolean> => {
    try {
      // Vérifier si le username existe déjà
      const { data: existingProfile } = await supabase
        .from('profiles')
        .select('username')
        .eq('username', username)
        .maybeSingle();

      if (existingProfile) {
        console.log('Username already exists');
        return false;
      }

      // Créer le compte utilisateur
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: {
            username: username,
          },
        },
      });

      if (error) {
        console.error('Erreur d\'inscription:', error.message);
        return false;
      }

      if (data.user) {
        console.log('User registered successfully:', data.user.id);
        
        // Attendre que le profil soit créé par le trigger
        await new Promise(resolve => setTimeout(resolve, 1000));
        
        // Vérifier que le profil a été créé
        const { data: profile } = await supabase
          .from('profiles')
          .select('*')
          .eq('id', data.user.id)
          .single();
        
        if (profile) {
          console.log('Profile created successfully:', profile.username);
        } else {
          console.log('Profile not found, will be created on next login');
        }
        
        return true;
      }

      console.log('No user data returned');
      return false;
    } catch (error) {
      console.error('Erreur d\'inscription:', error);
      return false;
    }
  };

  const logout = () => {
    supabase.auth.signOut();
    setUser(null);
  };

  const updateProfile = async (data: Partial<User>): Promise<boolean> => {
    if (!user) return false;

    try {
      // Préparer les données à mettre à jour
      const updateData: Partial<Profile> = {};
      if (data.username) updateData.username = data.username;
      if (data.email) updateData.email = data.email;
      if (data.avatar) updateData.avatar_url = data.avatar;

      // Mettre à jour le profil
      const { data: updatedProfile, error } = await supabase
        .from('profiles')
        .update(updateData)
        .eq('id', user.id)
        .select()
        .single();

      if (error) {
        console.error('Erreur de mise à jour:', error.message);
        return false;
      }

      if (updatedProfile) {
        setUser(profileToUser(updatedProfile));
        return true;
      }

      return false;
    } catch (error) {
      console.error('Erreur de mise à jour:', error);
      return false;
    }
  };

  const value: AuthContextType = {
    user,
    isLoading,
    login,
    register,
    logout,
    updateProfile,
  };

  return (
    <AuthContext.Provider value={value}>
      {children}
    </AuthContext.Provider>
  );
};