const { v2: cloudinary } = require('cloudinary');

const configureCloudinary = () => {
  const { CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET } = process.env;

  if (!CLOUDINARY_CLOUD_NAME || !CLOUDINARY_API_KEY || !CLOUDINARY_API_SECRET) {
    throw new Error(
      'Cloudinary credentials (CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, CLOUDINARY_API_SECRET) are missing in environment variables.'
    );
  }

  cloudinary.config({
    cloud_name: CLOUDINARY_CLOUD_NAME,
    api_key: CLOUDINARY_API_KEY,
    api_secret: CLOUDINARY_API_SECRET,
    secure: true,
  });
};

/**
 * Upload an in-memory Multer file buffer to Cloudinary.
 */
const uploadBufferToCloudinary = (buffer, { folder = 'railmadad-ai', resourceType = 'auto' } = {}) => {
  configureCloudinary();

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        folder,
        resource_type: resourceType,
      },
      (error, result) => {
        if (error) {
          return reject(new Error(`Cloudinary upload failed: ${error.message}`));
        }
        return resolve({
          url: result.secure_url,
          publicId: result.public_id,
          resourceType: result.resource_type,
        });
      }
    );

    stream.end(buffer);
  });
};

/**
 * Upload a base64 Data URI (e.g. from offline sync queue) to Cloudinary.
 */
const uploadDataUriToCloudinary = async (
  dataUri,
  { folder = 'railmadad-ai', resourceType = 'auto' } = {}
) => {
  configureCloudinary();

  const result = await cloudinary.uploader.upload(dataUri, {
    folder,
    resource_type: resourceType,
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    resourceType: result.resource_type,
  };
};

module.exports = {
  cloudinary,
  uploadBufferToCloudinary,
  uploadDataUriToCloudinary,
};
