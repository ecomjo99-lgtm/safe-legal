// Pages web du compte SAFE : suppression (supprimer-compte.html), confirmation
// d'email et nouveau mot de passe (compte.html).
// La clé ci-dessous est la clé PUBLIQUE de l'app : elle ne donne aucun droit sans
// l'email et le mot de passe du membre. La clé serveur ne doit jamais venir ici.
const API = 'https://xziswsgprasyvwtuwmvj.supabase.co';
const PUBLIC_KEY = 'sb_publishable_DU0L8EMB3DN-RWUiQazvqw_3R8qVjU7';
const PASSWORD_MIN = 8;

const ERRORS = {
  invalid_credentials: 'Email ou mot de passe incorrect.',
  email_not_confirmed: 'Email pas encore confirmé : ouvre d’abord le lien reçu à l’inscription.',
  weak_password: 'Mot de passe trop faible. Choisis-en un plus long.',
  same_password: 'C’est déjà ton mot de passe actuel. Choisis-en un autre.',
  over_request_rate_limit: 'Trop de tentatives. Réessaie dans quelques minutes.',
  over_email_send_rate_limit: 'Trop de demandes. Réessaie dans quelques minutes.',
};

async function call(method, path, body, token) {
  let res;
  try {
    res = await fetch(API + path, {
      method,
      headers: {
        apikey: PUBLIC_KEY,
        'Content-Type': 'application/json',
        ...(token ? { Authorization: `Bearer ${token}` } : {}),
      },
      body: JSON.stringify(body ?? {}),
    });
  } catch {
    throw new Error('Pas de connexion. Vérifie ton réseau.');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    throw new Error(ERRORS[data?.error_code] ?? 'Une erreur est survenue. Réessaie, ou écris-nous.');
  }
  return data;
}

// Branche un formulaire : bouton bloqué pendant l'envoi, erreur lue à voix haute.
function onSubmit(form, action) {
  const button = form.querySelector('button');
  const message = form.querySelector('.message');
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    button.disabled = true;
    message.textContent = '';
    try {
      await action(new FormData(form));
    } catch (error) {
      message.textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
}

function show(id) {
  for (const section of document.querySelectorAll('[data-step]')) section.hidden = section.id !== id;
  document.getElementById(id).querySelector('h1, h2')?.focus();
}

// ---------------------------------------------------------------- suppression
const deleteForm = document.getElementById('delete-form');
if (deleteForm) {
  onSubmit(deleteForm, async (fields) => {
    const session = await call('POST', '/auth/v1/token?grant_type=password', {
      email: fields.get('email').trim(),
      password: fields.get('password'),
    });
    await call('POST', '/rest/v1/rpc/delete_own_account', {}, session.access_token);
    deleteForm.reset();
    show('deleted');
  });
}

// ------------------------------------------- liens reçus par email (compte.html)
const resetForm = document.getElementById('reset-form');
if (resetForm) {
  const link = new URLSearchParams(location.hash.slice(1));
  // Le jeton ne doit rester ni dans la barre d'adresse, ni dans l'historique.
  history.replaceState(null, '', location.pathname);

  const token = link.get('access_token');
  if (link.get('error')) show('expired');
  else if (token && link.get('type') === 'recovery') show('reset');
  else if (token) show('confirmed');
  else show('ask');

  onSubmit(resetForm, async (fields) => {
    const password = fields.get('password');
    if (password.length < PASSWORD_MIN) throw new Error('8 caractères minimum.');
    if (password !== fields.get('again')) throw new Error('Les deux mots de passe sont différents.');
    await call('PUT', '/auth/v1/user', { password }, token);
    // Un mot de passe changé ferme toutes les sessions ouvertes, celle d'un voleur
    // comprise. Un échec ici ne remet pas en cause le nouveau mot de passe.
    await call('POST', '/auth/v1/logout?scope=global', {}, token).catch(() => {});
    resetForm.reset();
    show('changed');
  });

  for (const form of document.querySelectorAll('.ask-form')) {
    onSubmit(form, async (fields) => {
      const back = encodeURIComponent(location.origin + location.pathname);
      await call('POST', `/auth/v1/recover?redirect_to=${back}`, { email: fields.get('email').trim() });
      form.reset();
      show('sent');
    });
  }
}
