// routes/commentRoutes.js
const express = require('express');
const router = express.Router();
const { getCommentsByPostId, addComment } = require('../controllers/commentController');

router.get('/:postId', getCommentsByPostId);
router.post('/add', addComment);

module.exports = router;