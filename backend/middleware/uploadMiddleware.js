const multer = require('multer');

const ALLOWED_IMAGE_MIMES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
const ALLOWED_AUDIO_MIMES = ['audio/webm', 'audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/ogg', 'audio/mp4'];

const storage = multer.memoryStorage();

const fileFilter = (req, file, cb) => {
  if (file.fieldname === 'image' || file.fieldname === 'afterImage' || file.fieldname === 'beforeImage') {
    if (ALLOWED_IMAGE_MIMES.includes(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('Invalid image format. Allowed: JPEG, PNG, WEBP.'));
  }

  if (file.fieldname === 'audio') {
    if (ALLOWED_AUDIO_MIMES.includes(file.mimetype)) {
      return cb(null, true);
    }
    return cb(new Error('Invalid audio format. Allowed: WEBM, MP3, WAV, OGG, MP4.'));
  }

  return cb(new Error(`Unexpected upload field: ${file.fieldname}`));
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: 8 * 1024 * 1024, // 8 MB max per file
  },
});

module.exports = upload;
