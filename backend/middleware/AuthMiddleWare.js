const { connectDB, sql } = require('../config/db'); 

const verifyTokenMiddleware = async (req, res, next) => {
    const authHeader = req.headers.authorization;

    if (!authHeader) {
        return res.status(401).json({ success: false, message: 'Token bulunamadı!' });
    }

    const receivedToken = authHeader.split(' ')[1];

    if (receivedToken && receivedToken.endsWith('-key-123')) {
        const username = receivedToken.replace('-key-123', '');

        try {
            const pool = await connectDB();
            const result = await pool.request()
                .input('username', sql.NVarChar, username)
                .query(`
                    SELECT u.Id, u.IsAdmin 
                    FROM Users u 
                    INNER JOIN UserProfiles p ON u.Id = p.UserId 
                    WHERE p.Username = @username
                `);

            if (result.recordset.length > 0) {
                const dbUser = result.recordset[0];
                
                req.user = {
                    id: dbUser.Id,
                    username: username, // Bu satırı mutlaka ekle!
                    isAdmin: dbUser.IsAdmin === true || dbUser.IsAdmin === 1
                };

                return next(); // İşte bu silme fonksiyonuna gidiş bileti!
            }
        } 
        catch (err) {
            console.error("Middleware DB Hatası:", err);
            return res.status(500).json({ success: false, message: 'DB Hatası' });
        }
    }
    
    return res.status(401).json({ success: false, message: 'Geçersiz veya sahte token!' });
};

const verifyAdmin = (req, res, next) => {
    if (req.user && req.user.isAdmin) {
        next();
    } 
    else {
        res.status(403).json({ success: false, message: 'Admin yetkisi gerekiyor!' });
    }
};

module.exports = { verifyTokenMiddleware, verifyAdmin };