const dialog = document.querySelector('#authDialog');
const form = document.querySelector('#authForm');
const loginTab = document.querySelector('#loginTab');
const signupTab = document.querySelector('#signupTab');
const submitButton = document.querySelector('#submitButton');
const formMessage = document.querySelector('#formMessage');
const passwordInput = document.querySelector('#password');
const showPassword = document.querySelector('#showPassword');
const accountButton = document.querySelector('#accountButton');
const heroLogin = document.querySelector('#heroLogin');
const playerName = document.querySelector('#playerName');
const toast = document.querySelector('#toast');
const guestNotice = document.querySelector('#guestOnlyNotice');
const accountNotice = document.querySelector('#accountNotice');
let mode = 'login';
let currentUser = null;
let accountChanged = false;

function setMode(nextMode) {
  mode = nextMode;
  const isLogin = mode === 'login';
  loginTab.classList.toggle('active', isLogin);
  signupTab.classList.toggle('active', !isLogin);
  loginTab.setAttribute('aria-selected', String(isLogin));
  signupTab.setAttribute('aria-selected', String(!isLogin));
  submitButton.textContent = isLogin ? 'Log in' : 'Create account';
  passwordInput.autocomplete = isLogin ? 'current-password' : 'new-password';
  formMessage.textContent = '';
}

function openDialog() {
  if (currentUser) return logout();
  dialog.showModal();
  setTimeout(() => document.querySelector('#username').focus(), 50);
}

function showToast(message) {
  toast.textContent = message;
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2800);
}

function updateAccountUI(user) {
  currentUser = user;
  playerName.textContent = user ? user.username : 'Guest';
  heroLogin.hidden = Boolean(user);
  if (user) {
    accountButton.textContent = 'Log out';
  } else {
    accountButton.textContent = 'Log in or sign up';
  }
}

async function request(url, options = {}) {
  const response = await fetch(url, {
    ...options,
    headers: { ...(self!==top?{'X-Sloth-Frame':'1'}:{}), 'Content-Type': 'application/json', ...(options.headers || {}) }
  });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || 'Something went wrong.');
  return data;
}

async function logout() {
  try {
    await request('/api/logout', { method: 'POST' });
    accountChanged = true;
    updateAccountUI(null);
    showToast('You are logged out. See you in the canopy!');
  } catch (error) { showToast(error.message); }
}

accountButton.addEventListener('click', openDialog);
heroLogin.addEventListener('click', openDialog);
document.querySelector('#closeDialog').addEventListener('click', () => dialog.close());
loginTab.addEventListener('click', () => setMode('login'));
signupTab.addEventListener('click', () => setMode('signup'));
showPassword.addEventListener('change', () => {
  passwordInput.type = showPassword.checked ? 'text' : 'password';
});
dialog.addEventListener('close', () => {
  showPassword.checked = false;
  passwordInput.type = 'password';
});
dialog.addEventListener('click', event => {
  if (event.target === dialog) dialog.close();
});

form.addEventListener('submit', async event => {
  event.preventDefault();
  formMessage.className = 'form-message';
  formMessage.textContent = '';
  submitButton.disabled = true;
  submitButton.textContent = mode === 'login' ? 'Logging in…' : 'Creating account…';
  const fields = new FormData(form);
  const submittedMode = mode;
  loginTab.disabled = true;
  signupTab.disabled = true;
  try {
    const data = await request(`/api/${submittedMode}`, {
      method: 'POST',
      body: JSON.stringify({ username: fields.get('username'), password: fields.get('password') })
    });
    accountChanged = true;
    updateAccountUI(data.user);
    form.reset();
    dialog.close();
    showToast(submittedMode === 'login' ? `Welcome back, ${data.user.username}!` : `Welcome to the crew, ${data.user.username}!`);
  } catch (error) {
    formMessage.textContent = error.message;
  } finally {
    submitButton.disabled = false;
    loginTab.disabled = false;
    signupTab.disabled = false;
    submitButton.textContent = mode === 'login' ? 'Log in' : 'Create account';
  }
});

request('/api/me').then(data => {
  if (accountChanged) return;
  updateAccountUI(data.user);
  const guestOnly = data.storage === 'guest-only';
  guestNotice.hidden = !guestOnly;
  accountNotice.hidden = !guestOnly;
}).catch(() => {
  if (!accountChanged) updateAccountUI(null);
});
