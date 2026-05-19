const {connectDB, sql} = require('../config/db'); 
const fs = require('fs');
const path = require('path');

const register = async (req, res) => {
    try {
        const { name, username, email, password } = req.body;
        const pool = await connectDB();
        const isDuplicate = await pool.request()
            .input('email', sql.VarChar, email)
            .input('username', sql.VarChar, username)
            .query(`
                SELECT u.Email, p.Username 
                FROM Users u
                LEFT JOIN UserProfiles p ON u.Id = p.UserId
                WHERE u.Email = @email OR p.Username = @username
                `);

        if(isDuplicate.recordset.length) {
            return res.status(409).json({success: false, message: 'Bu E-posta veya Takma Ad zaten kullanımda.'});
        }
        
        const insertUserResult = await pool.request()  
            .input('email', sql.VarChar, email)
            .input('password', sql.VarChar, password)
            .query(`
                INSERT INTO Users (Email, Password)
                VALUES (@email, @password)
                SELECT SCOPE_IDENTITY() AS NewUserId;
                `);

        const newUserId = insertUserResult.recordset[0].NewUserId;

        await pool.request()
            .input('userId', sql.Int, newUserId)
            .input('fullName', sql.NVarChar, name)  
            .input('username', sql.NVarChar, username)
            .query('INSERT INTO UserProfiles (UserId, FullName, Username) VALUES (@userId, @fullName, @username)');

        res.status(201).json({ message: 'Kayıt işmei tamamlandı' });
    }
    catch(err) {
        console.error("BACKEND REGISTER HATA:", err);
        res.status(500).json({ error: 'database kayıt yapılamadı.' });
    }
};

const login = async (req, res) => {    
    try {
        const email = req.body.email;
        const password = req.body.password;

        if (!email || !password) {
            return res.status(400).json({ success: false, message: 'bakılacak veriler boş' });
        }

        const pool = await connectDB();
        const result = await pool.request()
            .input('email', sql.VarChar, email)
            .input('password', sql.VarChar, password)
            .query(`
                SELECT u.Email, p.FullName, p.Username, u.IsAdmin, u.Id as UserId
                FROM Users u
                INNER JOIN UserProfiles p ON u.Id = p.UserId
                WHERE u.Email = @email AND u.Password = @password
            `);
        
        if (result.recordset.length) {
            const user = result.recordset[0]; 
            const token = user.Username + '-key-123';
            res.json({ 
                success: true, 
                token: token, 
                userId: user.UserId,
                name: user.FullName,
                username: user.Username,
                email: user.Email,
                isAdmin: user.IsAdmin
            });
        } 
        else {
            console.log("BACKEND: Hatalı e-posta, şifre denemesi.");
            res.status(401).json({ success: false, message: 'E-posta veya şifre hatalı' });
        }
    }
    catch(err) {
        console.error("BACKEND LOGIN HATA:", err);
        res.status(500).json({ error: 'Sunucu hatası.' });
    }
};

const updateProfile = async (req, res) => {
    const { bio, username, isImageRemoved } = req.body;
    
    try {
        const pool = await connectDB();
        const userCheck = await pool.request()
            .input("username", sql.NVarChar, username)
            .query(`SELECT AvatarUrl FROM UserProfiles WHERE Username = @username`);
        
        const oldAvatarUrl = userCheck.recordset[0]?.AvatarUrl;

        if (req.file) {
            const newAvatarUrl = `/uploads/avatars/${req.file.filename}`;

            await pool.request()
                .input('bio', sql.NVarChar, bio)
                .input('avatarUrl', sql.NVarChar, newAvatarUrl)
                .input('username', sql.NVarChar, username)
                .query(`
                    UPDATE UserProfiles 
                    SET Bio = @bio, AvatarUrl = @avatarUrl 
                    WHERE Username = @username
                `);

            if (oldAvatarUrl && !oldAvatarUrl.includes('default_avatar.png')) {
                const oldFilePath = path.join(__dirname, '..', oldAvatarUrl);
                if (fs.existsSync(oldFilePath) && fs.lstatSync(oldFilePath).isFile()) {
                    fs.unlinkSync(oldFilePath);
                }
            }
            return res.status(200).json({ success: true, avatarUrl: newAvatarUrl });
        } 
        
        else if (isImageRemoved === 'true') {
            const defaultPath = '/uploads/avatars/default_avatar.png';

            await pool.request()
                .input('bio', sql.NVarChar, bio)
                .input('username', sql.NVarChar, username)
                .query(`
                    UPDATE UserProfiles 
                    SET Bio = @bio, AvatarUrl = '${defaultPath}' 
                    WHERE Username = @username
                `);

            if (oldAvatarUrl && !oldAvatarUrl.includes('default_avatar.png')) {
                const oldFilePath = path.join(__dirname, '..', oldAvatarUrl);
                if (fs.existsSync(oldFilePath) && fs.lstatSync(oldFilePath).isFile()) {
                    fs.unlinkSync(oldFilePath);
                }
            }
            return res.status(200).json({ success: true, avatarUrl: defaultPath });
        }

        else {
            await pool.request()
                .input('bio', sql.NVarChar, bio)
                .input('username', sql.NVarChar, username)
                .query(`UPDATE UserProfiles SET Bio = @bio WHERE Username = @username`);

            return res.status(200).json({ success: true, message: "Bio güncellendi" });
        }

    } 
    catch (err) {
        console.error("Profil güncelleme hatası:", err);
        res.status(500).json({ success: false, error: "Sunucu hatası" });
    }
};

const getUserProfile = async (req, res) => {
    try {
        const requestedUsername = req.params.username;
        const pool = await connectDB();

        const result = await pool.request()
            .input('username', sql.NVarChar, requestedUsername)
            .query(`
                SELECT u.Email, p.FullName, p.Username, p.Bio, p.AvatarUrl
                FROM Users u
                INNER JOIN UserProfiles p ON u.Id = p.UserId
                WHERE p.Username = @username
            `);

        if (result.recordset.length) {
            res.status(200).json({ success: true, profile: result.recordset[0] });
        } 
        else {
            res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı' });
        }
    } 
    catch (err) {
        console.error("BACKEND GET PROFILE HATA:", err);
        res.status(500).json({ error: 'Profil bilgileri çekilemedi.' });
    }
};

module.exports = {register, login, updateProfile, getUserProfile};