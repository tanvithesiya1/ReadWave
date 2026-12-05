const READWAVE_EMAIL_REGEX = /^[^\s@]+@readwave\.com$/i;

const normalizeEmail = (email = '') => email.trim().toLowerCase();

const isReadwaveEmail = (email = '') => READWAVE_EMAIL_REGEX.test(normalizeEmail(email));

module.exports = {
  READWAVE_EMAIL_REGEX,
  normalizeEmail,
  isReadwaveEmail
};
