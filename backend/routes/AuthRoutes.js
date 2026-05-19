const express = require('express');
const router = express.Router(); 
const upload = require('../controllers/UploadConfig');
const { verifyTokenMiddleware } = require('../middleware/AuthMiddleWare');
const { register, login, updateProfile, getUserProfile } = require('../controllers/authController');

router.put('/update-profile', upload.single('avatar'), updateProfile);

router.post('/register', register);     
router.post('/login', login);

router.get('/verify', verifyTokenMiddleware, (req, res) => {
    res.json({
        success: true,
        userId: req.user.id,
        username: req.user.username,
        isAdmin: !!req.user.isAdmin
    });
});
router.get('/profile/:username', getUserProfile);

module.exports = router;