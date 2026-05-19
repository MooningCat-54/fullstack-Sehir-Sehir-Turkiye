const express = require('express');
const router = express.Router();
const upload = require('../controllers/UploadConfig');
const { uploadOfficial } = require('../config/multerConfig');
const { verifyTokenMiddleware, verifyAdmin } = require('../middleware/AuthMiddleWare');
const {
    addPost, 
    getAllPosts, 
    getOfficialPlaces, 
    getUserPosts, 
    handleInteraction, 
    addOfficialPlace, 
    deleteOfficialPlace, 
    deletePost,
    updateOfficialPlace,
    updateUserPost,
    getSavedItems,
    toggleSaveItem,
    getPostById,
    getOfficialPlaceById
} = require('../controllers/postController');

router.post('/add', upload.single('image'), addPost);
router.get('/all', getAllPosts);
router.get('/official', getOfficialPlaces);
router.get('/user/:username', getUserPosts);
router.get('/saved/:username', getSavedItems);
router.get('/user-share/detail/:id', getPostById);
router.get('/official/detail/:id', getOfficialPlaceById);

router.post('/save-toggle', verifyTokenMiddleware, toggleSaveItem);
router.post('/:postId/interact', handleInteraction);
router.post('/official/add', uploadOfficial.fields([
    { name: 'image', maxCount: 1 },
    { name: 'additionalImage', maxCount: 1 }
]), addOfficialPlace);

router.put('/official/update/:id', uploadOfficial.fields([
    { name: 'image', maxCount: 1 },
    { name: 'additionalImage', maxCount: 1 }
]), updateOfficialPlace);
router.put('/user/update/:id', upload.single('image'), updateUserPost);

router.delete('/official/:id', verifyTokenMiddleware, verifyAdmin, deleteOfficialPlace);
router.delete('/user-share/:id', verifyTokenMiddleware, deletePost);

module.exports = router;