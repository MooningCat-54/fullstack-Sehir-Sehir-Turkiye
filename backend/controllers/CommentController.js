const sql = require('mssql');
const addComment = async (req, res) => {
    try {
        const { postId, username, commentText } = req.body;
        const pool = await sql.connect(); 

        await pool.request()
            .input('PostId', sql.Int, postId)
            .input('UsernameParam', sql.VarChar, username)
            .input('CommentText', sql.Text, commentText)
            .query(`
                INSERT INTO Comments (PostId, UserId, CommentText, CreatedAt)
                SELECT @PostId, UserId, @CommentText, GETDATE()
                FROM UserProfiles 
                WHERE Username = @UsernameParam
            `); 

        res.status(201).json({ success: true, message: "Yorum eklendi" });
    } 
    catch (error) {
        console.error("Yorum hatası:", error);
        res.status(500).json({ success: false, message: "Sunucu hatası" });
    }
};

const getCommentsByPostId = async (req, res) => {
    try {
        const { postId } = req.params;
        const pool = await sql.connect();
        
        const result = await pool.request()
            .input('PostId', sql.Int, postId)
            .query(`
                SELECT 
                    c.Id, 
                    c.CommentText, 
                    c.CreatedAt, 
                    up.Username, 
                    up.AvatarUrl
                FROM Comments c
                -- JOIN kısmını UserProfiles tablosuna ve UserId kolonuna göre düzelttik
                JOIN UserProfiles up ON c.UserId = up.UserId 
                WHERE c.PostId = @PostId
                ORDER BY c.CreatedAt DESC
            `);

        res.json({ success: true, comments: result.recordset });
    } 
    catch (error) {
        console.error("SQL Sorgu Hatası Detayı:", error.message); 
        res.status(500).json({ success: false, message: "Yorumlar getirilemedi.", error: error.message });
    }
};

module.exports = { addComment, getCommentsByPostId };