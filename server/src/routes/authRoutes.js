const express = require('express');
const upload = require('../middleware/uploadMiddleware');
const { register, login, logout } = require('../controllers/authController');

const router = express.Router();

router.post('/register', upload.single('photo'), register);
router.post('/login', login);
router.post('/logout', logout);

module.exports = router;
