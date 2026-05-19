// index.js (Ana Dosya) çalıştırmak için --node index.js--
const express = require('express');
const cors = require('cors');
const authRoutes = require('./routes/AuthRoutes'); // dataları yayınlamamız için 
const path = require('path');
const postRoutes = require('./routes/postRoutes');
const commentRoutes = require('./routes/commentRoutes');

const app = express(); //expressi çalıştırmak için app değişkenine atadık

app.use(cors()); //backend ve frontend portlarını birbirine eşitliyor
app.use(express.json()); //verileri json formatında yazdırmk için

// endpointe benzeyen bir yapı async yok çünkü ekrana yazı yazdırmak dışında birşey yapmıyor
app.get('/', (req, res) => {
    res.send('backend çalışıyor');
});

// backend de api/auth adresindeki veriler istenirse authroutes çalışsın
app.use('/api/auth', authRoutes); 
// uploads yolundaki veriler/resimler dışarıya göndermek için
app.use('/uploads', express.static(path.join(__dirname, 'uploads')));

app.use('/api/posts', postRoutes);

app.use('/api/comments', commentRoutes);

app.listen(5000, () => console.log('Sunucu 5000 portunda çalışıyor.'));