const multer = require('multer');
const path = require('path');

const storage = multer.diskStorage({
    destination: (req, file, cb) => {
        let folder;
        if (file.mimetype.startsWith('video')) {
            folder = 'uploads/videos';
        } 
        else if (req.body.type === 'post') {
            folder = 'uploads/posts';
        } 
        else {
            folder = 'uploads/avatars';
        }

        cb(null, folder); 
    },
    filename: (req, file, cb) => {
        const uniqueName = Date.now() + '-' + file.originalname;
        cb(null, uniqueName);
    }
});

const fileFilter = (req, file, cb) => {
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'video/mp4'];
    if (allowedTypes.includes(file.mimetype)) {
        cb(null, true);
    } 
    else {
        cb(new Error('Desteklenmeyen dosya türü!'), false);
    }
};

const upload = multer({ 
    storage: storage,
    fileFilter: fileFilter,
    limits: { fileSize: 50 * 1024 * 1024 } 
});

module.exports = upload;