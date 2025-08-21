/*
  # Désactiver la confirmation d'email

  1. Configuration
    - Désactive la confirmation d'email pour permettre la création de comptes sans validation
    - Les utilisateurs peuvent se connecter immédiatement après inscription
*/

-- Note: Cette configuration doit être faite dans le dashboard Supabase
-- Authentication > Settings > Email Auth
-- Décocher "Enable email confirmations"

-- Alternativement, on peut créer une fonction pour auto-confirmer les utilisateurs
CREATE OR REPLACE FUNCTION auto_confirm_user()
RETURNS TRIGGER AS $$
BEGIN
  -- Auto-confirmer l'utilisateur lors de l'inscription
  NEW.email_confirmed_at = NOW();
  NEW.confirmed_at = NOW();
  RETURN NEW;
END;
$$ LANGUAGE plpgsql SECURITY DEFINER;

-- Créer le trigger pour auto-confirmer les nouveaux utilisateurs
DROP TRIGGER IF EXISTS auto_confirm_user_trigger ON auth.users;
CREATE TRIGGER auto_confirm_user_trigger
  BEFORE INSERT ON auth.users
  FOR EACH ROW
  EXECUTE FUNCTION auto_confirm_user();