/*
  # Désactiver la confirmation email et corriger la création de compte

  1. Configuration
    - Désactive la confirmation email obligatoire
    - Configure l'auto-confirmation des utilisateurs
    
  2. Fonction de création automatique de profil
    - Améliore la fonction handle_new_user pour une création plus robuste
    - Gère les erreurs potentielles
    
  3. Fonction d'auto-confirmation
    - Confirme automatiquement tous les nouveaux utilisateurs
*/

-- Fonction améliorée pour créer automatiquement un profil utilisateur
CREATE OR REPLACE FUNCTION handle_new_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Insérer le nouveau profil avec gestion d'erreur
  INSERT INTO public.profiles (id, username, email, created_at, updated_at)
  VALUES (
    NEW.id,
    COALESCE(NEW.raw_user_meta_data->>'username', split_part(NEW.email, '@', 1)),
    NEW.email,
    NOW(),
    NOW()
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    updated_at = NOW();
  
  RETURN NEW;
EXCEPTION
  WHEN OTHERS THEN
    -- Log l'erreur mais ne pas faire échouer l'insertion
    RAISE WARNING 'Erreur lors de la création du profil pour %: %', NEW.id, SQLERRM;
    RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Fonction pour auto-confirmer les utilisateurs
CREATE OR REPLACE FUNCTION auto_confirm_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-confirmer l'email si pas déjà confirmé
  IF NEW.email_confirmed_at IS NULL THEN
    NEW.email_confirmed_at = NOW();
  END IF;
  
  -- Auto-confirmer le téléphone si pas déjà confirmé
  IF NEW.phone_confirmed_at IS NULL AND NEW.phone IS NOT NULL THEN
    NEW.phone_confirmed_at = NOW();
  END IF;
  
  RETURN NEW;
END;
$$ LANGUAGE plpgsql;

-- Supprimer les anciens triggers s'ils existent
DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
DROP TRIGGER IF EXISTS on_auth_user_confirmed ON auth.users;

-- Créer le trigger pour auto-confirmer avant insertion
CREATE TRIGGER on_auth_user_created
  BEFORE INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION auto_confirm_user();

-- Créer le trigger pour créer le profil après insertion/mise à jour
CREATE TRIGGER on_auth_user_profile_created
  AFTER INSERT OR UPDATE ON auth.users
  FOR EACH ROW EXECUTE FUNCTION handle_new_user();

-- Mettre à jour les utilisateurs existants non confirmés (optionnel)
UPDATE auth.users 
SET email_confirmed_at = NOW() 
WHERE email_confirmed_at IS NULL;