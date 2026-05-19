const { connectDB, sql } = require('../config/db');
const fs = require('fs');
const path = require('path');

const addPost = async (req, res) => {
    try {
        const { username, caption, city, category } = req.body;
        const imageUrl = req.file ? `/uploads/posts/${req.file.filename}` : null;
        const pool = await connectDB();
        const userResult = await pool.request()
            .input('username', sql.NVarChar, username)
            .query('SELECT UserId FROM UserProfiles WHERE Username = @username');

        if (userResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı' });
        }

        const userId = userResult.recordset[0].UserId;

        await pool.request()
            .input('userId', sql.Int, userId)
            .input('imageUrl', sql.NVarChar, imageUrl)
            .input('caption', sql.NVarChar, caption)
            .input('city', sql.NVarChar, city)
            .input('category', sql.NVarChar, category)
            .query(`
                INSERT INTO Posts (UserId, ImageUrl, Caption, City, Category, CreatedAt)
                VALUES (@userId, @imageUrl, @caption, @city, @category, GETDATE())
            `);

        res.status(201).json({ success: true, message: 'Paylaşım başarıyla oluşturuldu' });
    } 
    catch (err) {
        console.error("ADD POST HATA:", err);
        res.status(500).json({ error: 'Paylaşım kaydedilemedi.' });
    }
};

const getAllPosts = async (req, res) => {
    try {
        const pool = await connectDB();
        const currentUserId = req.query.userId ? parseInt(req.query.userId) : 0;

        const result = await pool.request()
            .input('currentUserId', sql.Int, currentUserId)
            .query(`
                SELECT 
                    p.*, 
                    up.Username, 
                    up.AvatarUrl,
                    ISNULL((SELECT COUNT(*) FROM PostInteractions WHERE PostId = p.Id AND InteractionType = 1), 0) as LikeCount,
                    ISNULL((SELECT COUNT(*) FROM PostInteractions WHERE PostId = p.Id AND InteractionType = 2), 0) as DislikeCount,
                    (SELECT InteractionType FROM PostInteractions WHERE PostId = p.Id AND UserId = @currentUserId) as UserInteraction,
                    ISNULL((SELECT COUNT(*) FROM SavedItems WHERE TargetId = p.Id AND ItemType = 'POST' AND UserId = @currentUserId), 0) as IsSaved
                FROM Posts p
                JOIN UserProfiles up ON p.UserId = up.UserId
                ORDER BY p.CreatedAt DESC
            `);

        res.json({ success: true, posts: result.recordset });
    } 
    catch (err) {
        console.error("SQL Hatası:", err.message);
        res.status(500).json({ success: false });
    }
};

const getOfficialPlaces = async (req, res) => {
    try {
        const pool = await connectDB();
        const currentUserId = req.query.userId ? parseInt(req.query.userId) : 0;

        const result = await pool.request()
            .input('currentUserId', sql.Int, currentUserId)
            .query(`
                SELECT 
                    op.*,
                    ISNULL((SELECT COUNT(*) FROM SavedItems WHERE TargetId = op.Id AND ItemType = 'OFFICIAL' AND UserId = @currentUserId), 0) AS IsSaved,
                    (
                        SELECT STRING_AGG(c.CategoryName, ', ') 
                        FROM [dbo].[PlaceCategories] pc
                        INNER JOIN [dbo].[Categories] c ON pc.CategoryId = c.Id
                        WHERE pc.PlaceId = op.Id
                    ) AS Category

                FROM OfficialPlaces op
                ORDER BY op.Id DESC
            `);

        res.json({ success: true, places: result.recordset });
    } 
    catch (err) {
        console.error("SQL Resmi Rotalar Hatası:", err.message);
        res.status(500).json({ success: false });
    }
};

const getUserPosts = async (req, res) => {
    const { username } = req.params;
    try {
        const pool = await connectDB();
        const result = await pool.request()
            .input('username', sql.NVarChar, username)
            .query(`
                SELECT 
                    p.*, 
                    u.FullName, 
                    u.AvatarUrl 
                FROM Posts p
                JOIN UserProfiles u ON p.UserId = u.UserId
                WHERE u.Username = @username
                ORDER BY p.CreatedAt DESC
            `);

        res.json({ success: true, posts: result.recordset });
    } 
    catch (err) {
        console.error("Kullanıcı postları çekilirken hata:", err);
        res.status(500).json({ success: false, error: 'Paylaşımlar yüklenemedi.' });
    }
};

const handleInteraction = async (req, res) => {
    const { postId } = req.params;
    const { userId, type } = req.body;

    try {
        const pool = await connectDB();
        
        await pool.request()
            .input('postId', sql.Int, postId)
            .input('userId', sql.Int, userId)
            .input('type', sql.Int, type)
            .query(`
                DECLARE @CurrentType INT;
                SELECT @CurrentType = InteractionType FROM PostInteractions WHERE PostId = @postId AND UserId = @userId;

                IF @CurrentType IS NULL
                    INSERT INTO PostInteractions (PostId, UserId, InteractionType) VALUES (@postId, @userId, @type);
                ELSE IF @CurrentType = @type
                    DELETE FROM PostInteractions WHERE PostId = @postId AND UserId = @userId;
                ELSE
                    UPDATE PostInteractions SET InteractionType = @type WHERE PostId = @postId AND UserId = @userId;
            `);

        const finalStats = await pool.request()
            .input('postId', sql.Int, postId)
            .input('userId', sql.Int, userId)
            .query(`
                SELECT 
                    (SELECT COUNT(*) FROM PostInteractions WHERE PostId = @postId AND InteractionType = 1) as LikeCount,
                    (SELECT COUNT(*) FROM PostInteractions WHERE PostId = @postId AND InteractionType = 2) as DislikeCount,
                    (SELECT InteractionType FROM PostInteractions WHERE PostId = @postId AND UserId = @userId) as UserInteraction
            `);

        const result = finalStats.recordset[0];

        res.json({ 
            success: true, 
            likes: result.LikeCount, 
            dislikes: result.DislikeCount, 
            myStatus: result.UserInteraction 
        });

    } 
    catch (err) {
        console.error(err);
        res.status(500).json({ success: false, error: err.message });
    }
};

const addOfficialPlace = async (req, res) => {
    const { title, city, description, locationDetail, detailedContent, categoryIds } = req.body;
    const mainImageFile = req.files && req.files['image'] ? req.files['image'][0] : null;
    const additionalImageFile = req.files && req.files['additionalImage'] ? req.files['additionalImage'][0] : null;
    const mainImage = mainImageFile ? `/uploads/official/${mainImageFile.filename}` : null;
    const additionalImage = additionalImageFile ? `/uploads/official/${additionalImageFile.filename}` : null;

    let pool;
    try {
        pool = await connectDB();
        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            const placeResult = await transaction.request()
                .input('title', sql.NVarChar, title)
                .input('city', sql.NVarChar, city)
                .input('desc', sql.NVarChar, description || '')
                .input('loc', sql.NVarChar, locationDetail || '')
                .input('img', sql.NVarChar, mainImage)
                .query(`
                    INSERT INTO OfficialPlaces (Title, City, Description, LocationDetail, MainImage)
                    OUTPUT INSERTED.Id
                    VALUES (@title, @city, @desc, @loc, @img)
                `);

            const newPlaceId = placeResult.recordset[0].Id;

            await transaction.request()
                .input('placeId', sql.Int, newPlaceId)
                .input('detailedContent', sql.NVarChar, detailedContent || '')
                .input('additionalImage', sql.NVarChar, additionalImage)
                .query(`
                    INSERT INTO OfficialPlaceDetails (PlaceId, DetailedContent, AdditionalImage)
                    VALUES (@placeId, @detailedContent, @additionalImage)
                `);

            if (categoryIds) {
                const catIds = typeof categoryIds === 'string' ? JSON.parse(categoryIds) : categoryIds;
                if (Array.isArray(catIds)) {
                    for (const catId of catIds) {
                        await transaction.request()
                            .input('placeId', sql.Int, newPlaceId)
                            .input('catId', sql.Int, parseInt(catId))
                            .query(`
                                INSERT INTO PlaceCategories (PlaceId, CategoryId)
                                VALUES (@placeId, @catId)
                            `);
                    }
                }
            }

            await transaction.commit();
            res.status(201).json({ success: true, message: "Mekan, detaylar ve kategoriler başarıyla oluşturuldu!" });

        } 
        catch (innerErr) {
            await transaction.rollback();
            throw innerErr;
        }
    } catch (err) {
        console.error("ADD OFFICIAL PLACE ERROR:", err);
        res.status(500).json({ success: false, error: "Sunucu hatası oluştu." });
    }
};

const deletePost = async (req, res) => {
    const { id } = req.params;
    const requestUserId = req.user.id; 
    const isAdmin = req.user.isAdmin;

    try {
        const pool = await connectDB();
        
        const postCheck = await pool.request()
            .input('id', sql.Int, id)
            .query("SELECT UserId, ImageUrl FROM Posts WHERE Id = @id");

        if (postCheck.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Post bulunamadı." });
        }

        const targetPost = postCheck.recordset[0];

        if (targetPost.UserId !== requestUserId && !isAdmin) {
            return res.status(403).json({ success: false, message: "Yetkiniz yok." });
        }

        await pool.request()
            .input('id', sql.Int, id)
            .query("DELETE FROM PostInteractions WHERE PostId = @id");

        await pool.request()
            .input('id', sql.Int, id)
            .query("DELETE FROM Comments WHERE PostId = @id");
        
        await pool.request()
            .input('id', sql.Int, id)
            .query("DELETE FROM Posts WHERE Id = @id");
        
        if (targetPost.ImageUrl) {
            const filePath = path.join(__dirname, '..', targetPost.ImageUrl);
            if (fs.existsSync(filePath)) {
                fs.unlinkSync(filePath);
            }
        }
        
        res.status(200).json({ success: true, message: "Paylaşım ve tüm etkileşimler silindi." });

    } 
    catch (err) {
        console.error("Silme Hatası:", err);
        res.status(500).json({ success: false, error: err.message });
    }
};

const deleteOfficialPlace = async (req, res) => {
    const id = parseInt(req.params.id);

    try {
        const pool = await connectDB();
        
        const imagesResult = await pool.request()
            .input('id', sql.Int, id)
            .query(`
                SELECT op.MainImage, opd.AdditionalImage 
                FROM OfficialPlaces op
                LEFT JOIN OfficialPlaceDetails opd ON op.Id = opd.PlaceId
                WHERE op.Id = @id
            `);

        if (imagesResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: "Silinecek kayıt bulunamadı." });
        }

        const { MainImage, AdditionalImage } = imagesResult.recordset[0];
        const rootDir = path.resolve(__dirname, '..');

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            await transaction.request()
                .input('id', sql.Int, id)
                .query("DELETE FROM PlaceCategories WHERE PlaceId = @id");

            await transaction.request()
                .input('id', sql.Int, id)
                .query("DELETE FROM OfficialPlaceDetails WHERE PlaceId = @id");
            
            await transaction.request()
                .input('id', sql.Int, id)
                .query("DELETE FROM OfficialPlaces WHERE Id = @id");

            await transaction.commit();

            if (MainImage && !MainImage.includes('default')) {
                const absPath = path.join(rootDir, MainImage.replace(/^\//, ''));
                if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
            }

            if (AdditionalImage) {
                const absPath = path.join(rootDir, AdditionalImage.replace(/^\//, ''));
                if (fs.existsSync(absPath)) fs.unlinkSync(absPath);
            }

            res.status(200).json({ success: true, message: "Kayıt, bağlı detaylar ve tüm resimler başarıyla silindi." });

        } 
        catch (innerErr) {
            await transaction.rollback();
            throw innerErr;
        }

    } 
    catch (err) {
        console.error("Resmi Rota Silme Hatası:", err);
        res.status(500).json({ success: false, error: "Silme işlemi esnasında sunucu hatası oluştu." });
    }
};

const updateOfficialPlace = async (req, res) => {
    const { id } = req.params;
    const { title, city, description, locationDetail, detailedContent, categoryIds } = req.body;

    const mainImageFile = req.files && req.files['image'] ? req.files['image'][0] : null;
    const additionalImageFile = req.files && req.files['additionalImage'] ? req.files['additionalImage'][0] : null;

    try {
        const pool = await connectDB();
        const currentData = await pool.request()
            .input('id', sql.Int, id)
            .query(`
                SELECT op.MainImage, opd.AdditionalImage 
                FROM OfficialPlaces op
                LEFT JOIN OfficialPlaceDetails opd ON op.Id = opd.PlaceId
                WHERE op.Id = @id
            `);

        if (currentData.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Rota bulunamadı.' });
        }

        const oldMainImage = currentData.recordset[0].MainImage;
        const oldAdditionalImage = currentData.recordset[0].AdditionalImage;

        let finalMainImage = oldMainImage;
        let finalAdditionalImage = oldAdditionalImage;

        const rootDir = path.resolve(__dirname, '..');

        if (mainImageFile) {
            finalMainImage = `/uploads/official/${mainImageFile.filename}`;
            if (oldMainImage && !oldMainImage.includes('default')) {
                const cleanPath = oldMainImage.replace(/^\//, '');
                const absPath = path.join(rootDir, cleanPath);
                
                if (fs.existsSync(absPath)) {
                    fs.unlinkSync(absPath);
                    console.log(`🗑️ Eski ana resim başarıyla silindi: ${absPath}`);
                } else {
                    console.log(`⚠️ Eski ana resim diskte bulunamadı: ${absPath}`);
                }
            }
        }

        if (additionalImageFile) {
            finalAdditionalImage = `/uploads/official/${additionalImageFile.filename}`;
            if (oldAdditionalImage) {
                const cleanPath = oldAdditionalImage.replace(/^\//, '');
                const absPath = path.join(rootDir, cleanPath);
                
                if (fs.existsSync(absPath)) {
                    fs.unlinkSync(absPath);
                    console.log(`🗑️ Eski ek resim başarıyla silindi: ${absPath}`);
                } else {
                    console.log(`⚠️ Eski ek resim diskte bulunamadı: ${absPath}`);
                }
            }
        }

        const transaction = new sql.Transaction(pool);
        await transaction.begin();

        try {
            await transaction.request()
                .input('id', sql.Int, id)
                .input('title', sql.NVarChar, title)
                .input('city', sql.NVarChar, city)
                .input('description', sql.NVarChar, description || '')
                .input('locationDetail', sql.NVarChar, locationDetail || '')
                .input('mainImage', sql.NVarChar, finalMainImage)
                .query(`
                    UPDATE OfficialPlaces 
                    SET Title = @title, City = @city, Description = @description, 
                        LocationDetail = @locationDetail, MainImage = @mainImage
                    WHERE Id = @id
                `);

            await transaction.request()
                .input('id', sql.Int, id)
                .input('detailedContent', sql.NVarChar, detailedContent || '')
                .input('additionalImage', sql.NVarChar, finalAdditionalImage)
                .query(`
                    IF EXISTS (SELECT 1 FROM OfficialPlaceDetails WHERE PlaceId = @id)
                    BEGIN
                        UPDATE OfficialPlaceDetails 
                        SET DetailedContent = @detailedContent, AdditionalImage = @additionalImage
                        WHERE PlaceId = @id
                    END
                    ELSE
                    BEGIN
                        INSERT INTO OfficialPlaceDetails (PlaceId, DetailedContent, AdditionalImage)
                        VALUES (@id, @detailedContent, @additionalImage)
                    END
                `);

            if (categoryIds) {
                await transaction.request().input('id', sql.Int, id).query('DELETE FROM PlaceCategories WHERE PlaceId = @id');
                const catIds = typeof categoryIds === 'string' ? JSON.parse(categoryIds) : categoryIds;
                if (Array.isArray(catIds)) {
                    for (const catId of catIds) {
                        await transaction.request()
                            .input('placeId', sql.Int, id)
                            .input('catId', sql.Int, parseInt(catId))
                            .query('INSERT INTO PlaceCategories (PlaceId, CategoryId) VALUES (@placeId, @catId)');
                    }
                }
            }

            await transaction.commit();
            res.status(200).json({ success: true, message: 'Rota ve detayları başarıyla güncellendi!' });

        } 
        catch (err) {
            await transaction.rollback();
            throw err;
        }
    } catch (err) {
        console.error("UPDATE OFFICIAL PLACE ERROR:", err);
        res.status(500).json({ success: false, error: 'İşlem başarısız.' });
    }
};

const updateUserPost = async (req, res) => {
    const { id } = req.params;
    const { caption, city, category } = req.body; 
    const image = req.file;

    try {
        const pool = await connectDB();
        const currentData = await pool.request()
            .input('id', sql.Int, id)
            .query('SELECT ImageUrl FROM [dbo].[Posts] WHERE Id = @id');

        if (currentData.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Güncellenecek gönderi bulunamadı.' });
        }

        const oldImagePath = currentData.recordset[0].ImageUrl;
        let finalImageUrl = oldImagePath;

        if (image) {
            finalImageUrl = `/uploads/posts/${image.filename}`;

            if (oldImagePath && !oldImagePath.includes('default')) {
                const absolutePath = path.join(__dirname, '..', oldImagePath);
                fs.unlink(absolutePath, (err) => {
                    if (err) console.error("Eski resim silinirken hata:", err);
                });
            }
        }

        await pool.request()
            .input('id', sql.Int, id)
            .input('caption', sql.NVarChar, caption)
            .input('city', sql.NVarChar, city)
            .input('category', sql.NVarChar, category)
            .input('imageUrl', sql.NVarChar, finalImageUrl)
            .query(`
                UPDATE [dbo].[Posts]
                SET Caption = @caption,
                    City = @city,
                    Category = @category,
                    ImageUrl = @imageUrl
                WHERE Id = @id
            `);

        res.status(200).json({ success: true, message: 'Gönderi başarıyla güncellendi.' });

    } 
    catch (err) {
        console.error("UPDATE USER POST ERROR:", err);
        res.status(500).json({ success: false, error: 'Gönderi güncellenirken bir hata oluştu.' });
    }
};

const getSavedItems = async (req, res) => {
    const { username } = req.params;

    try {
        const pool = await connectDB();

        const userResult = await pool.request()
            .input('username', sql.NVarChar, username)
            .query('SELECT UserId FROM [dbo].[UserProfiles] WHERE Username = @username');

        if (userResult.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Kullanıcı bulunamadı.' });
        }

        const userId = userResult.recordset[0].UserId;

        const savedItemsQuery = `
            SELECT 
                s.Id AS SavedItemId, s.ItemType, s.CreatedAt AS SavedAt,
                op.Id AS Id, op.Title AS Title, op.Description AS Description, NULL AS Caption,                
                op.City AS City, op.LocationDetail AS LocationDetail, op.MainImage AS MainImage, NULL AS ImageUrl,               
                (
                    SELECT STRING_AGG(c.CategoryName, ', ') 
                    FROM [dbo].[PlaceCategories] pc
                    INNER JOIN [dbo].[Categories] c ON pc.CategoryId = c.Id
                    WHERE pc.PlaceId = op.Id
                ) AS Category,
                NULL AS Username, NULL AS AvatarUrl, NULL AS LikeCount, NULL AS DislikeCount, NULL AS UserInteraction,
                1 AS IsSaved,
                NULL AS UserId 
            FROM [dbo].[SavedItems] s
            INNER JOIN [dbo].[OfficialPlaces] op ON s.TargetId = op.Id
            WHERE s.UserId = @userId AND s.ItemType = 'OFFICIAL'

            UNION ALL

            SELECT 
                s.Id AS SavedItemId, s.ItemType, s.CreatedAt AS SavedAt,
                p.Id AS Id, NULL AS Title, NULL AS Description, p.Caption AS Caption,
                p.City AS City, NULL AS LocationDetail, NULL AS MainImage, p.ImageUrl AS ImageUrl,
                p.Category AS Category, up.Username AS Username, up.AvatarUrl AS AvatarUrl,       
                (SELECT COUNT(*) FROM [dbo].[PostInteractions] WHERE PostId = p.Id AND InteractionType = 1) AS LikeCount,
                (SELECT COUNT(*) FROM [dbo].[PostInteractions] WHERE PostId = p.Id AND InteractionType = 2) AS DislikeCount,
                (SELECT InteractionType FROM [dbo].[PostInteractions] WHERE PostId = p.Id AND UserId = @userId) AS UserInteraction,
                1 AS IsSaved,
                p.UserId AS UserId 
            FROM [dbo].[SavedItems] s
            INNER JOIN [dbo].[Posts] p ON s.TargetId = p.Id
            INNER JOIN [dbo].[UserProfiles] up ON p.UserId = up.UserId
            WHERE s.UserId = @userId AND s.ItemType = 'POST'
            
            ORDER BY SavedAt DESC;
        `;

        const result = await pool.request()
            .input('userId', sql.Int, userId)
            .query(savedItemsQuery);

        res.status(200).json({ success: true, posts: result.recordset });

    } 
    catch (err) {
        console.error("SAVED ITEMS FETCH ERROR:", err);
        res.status(500).json({ success: false, error: 'Kaydedilenler getirilirken bir hata oluştu.' });
    }
};

const toggleSaveItem = async (req, res) => {
    const { targetId, itemType } = req.body;
    const userId = req.user.id;

    if (!targetId || !itemType) {
        return res.status(400).json({ success: false, message: 'Eksik parametreler (targetId veya itemType).' });
    }

    try {
        const pool = await connectDB();
        const checkResult = await pool.request()
            .input('userId', sql.Int, userId)
            .input('targetId', sql.Int, targetId)
            .input('itemType', sql.NVarChar, itemType)
            .query(`
                SELECT Id FROM [dbo].[SavedItems] 
                WHERE UserId = @userId AND TargetId = @targetId AND ItemType = @itemType
            `);

        if (checkResult.recordset.length > 0) {
            await pool.request()
                .input('userId', sql.Int, userId)
                .input('targetId', sql.Int, targetId)
                .input('itemType', sql.NVarChar, itemType)
                .query(`
                    DELETE FROM [dbo].[SavedItems] 
                    WHERE UserId = @userId AND TargetId = @targetId AND ItemType = @itemType
                `);

            return res.status(200).json({ success: true, isSaved: false, message: 'Kaydedilenlerden kaldırıldı.' });
        } 
        else {
            await pool.request()
                .input('userId', sql.Int, userId)
                .input('targetId', sql.Int, targetId)
                .input('itemType', sql.NVarChar, itemType)
                .query(`
                    INSERT INTO [dbo].[SavedItems] (UserId, TargetId, ItemType, CreatedAt)
                    VALUES (@userId, @targetId, @itemType, GETDATE())
                `);

            return res.status(201).json({ success: true, isSaved: true, message: 'Başarıyla kaydedildi.' });
        }

    } 
    catch (err) {
        console.error("TOGGLE SAVE ITEM ERROR:", err);
        res.status(500).json({ success: false, error: 'Kaydetme işlemi esnasında bir sunucu hatası oluştu.' });
    }
};

const getPostById = async (req, res) => {
    const { id } = req.params;
    const currentUserId = req.query.userId ? parseInt(req.query.userId) : 0;

    try {
        const pool = await connectDB();
        const query = `
            SELECT 
                p.Id AS Id,
                p.Caption AS Caption,
                p.City AS City,
                p.ImageUrl AS ImageUrl,
                p.Category AS Category,
                p.UserId AS UserId,
                p.CreatedAt AS CreatedAt,
                up.Username AS Username,
                up.AvatarUrl AS AvatarUrl,
                (SELECT COUNT(*) FROM [dbo].[PostInteractions] WHERE PostId = p.Id AND InteractionType = 1) AS LikeCount,
                (SELECT COUNT(*) FROM [dbo].[PostInteractions] WHERE PostId = p.Id AND InteractionType = 2) AS DislikeCount,
                (SELECT InteractionType FROM [dbo].[PostInteractions] WHERE PostId = p.Id AND UserId = @currentUserId) AS UserInteraction,
                ISNULL((SELECT COUNT(*) FROM SavedItems WHERE TargetId = p.Id AND ItemType = 'POST' AND UserId = @currentUserId), 0) AS IsSaved
                
            FROM [dbo].[Posts] p
            INNER JOIN [dbo].[UserProfiles] up ON p.UserId = up.UserId
            WHERE p.Id = @id
        `;

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('currentUserId', sql.Int, currentUserId)
            .query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Gönderi bulunamadı.' });
        }

        res.status(200).json({ success: true, post: result.recordset[0] });
    } 
    catch (err) {
        console.error("GET POST BY ID ERROR:", err);
        res.status(500).json({ success: false, error: 'Gönderi detayları getirilirken sunucu hatası oluştu.' });
    }
};

const getOfficialPlaceById = async (req, res) => {
    const { id } = req.params;
    const currentUserId = req.query.userId ? parseInt(req.query.userId) : 0;

    try {
        const pool = await connectDB();
        const query = `
            SELECT 
                op.Id AS Id,
                op.Title AS Title,
                op.City AS City,
                op.LocationDetail AS LocationDetail,
                op.MainImage AS MainImage,
                opd.DetailedContent AS DetailedContent,
                opd.AdditionalImage AS AdditionalImage,
                
                ISNULL((SELECT COUNT(*) FROM SavedItems WHERE TargetId = op.Id AND ItemType = 'OFFICIAL' AND UserId = @currentUserId), 0) AS IsSaved,
                
                (
                    SELECT STRING_AGG(c.CategoryName, ', ') 
                    FROM [dbo].[PlaceCategories] pc
                    INNER JOIN [dbo].[Categories] c ON pc.CategoryId = c.Id
                    WHERE pc.PlaceId = op.Id
                ) AS Category
            FROM [dbo].[OfficialPlaces] op
            -- INNER JOIN yerine LEFT JOIN yapıyoruz ki detay tablosu boş olsa bile 404 vermesin, ana bilgileri getirsin!
            LEFT JOIN [dbo].[OfficialPlaceDetails] opd ON op.Id = opd.PlaceId
            WHERE op.Id = @id
        `;

        const result = await pool.request()
            .input('id', sql.Int, id)
            .input('currentUserId', sql.Int, currentUserId)
            .query(query);

        if (result.recordset.length === 0) {
            return res.status(404).json({ success: false, message: 'Resmi rota bulunamadı.' });
        }

        res.status(200).json({ success: true, place: result.recordset[0] });

    } 
    catch (err) {
        console.error("GET OFFICIAL PLACE BY ID ERROR:", err);
        res.status(500).json({ success: false, error: 'Resmi rota detayları getirilirken sunucu hatası oluştu.' });
    }
};

module.exports = {
    addPost, 
    getAllPosts, 
    getOfficialPlaces, 
    getUserPosts, 
    handleInteraction, 
    addOfficialPlace,
    deletePost, 
    deleteOfficialPlace, 
    updateOfficialPlace,
    updateUserPost,
    getSavedItems,
    toggleSaveItem,
    getPostById,
    getOfficialPlaceById
};