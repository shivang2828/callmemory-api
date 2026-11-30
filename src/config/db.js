const mongoose = require('mongoose');
const config = require('./index');

async function connectMongo(uri = config.mongoUri) {
  // Fail fast if Mongo is unreachable instead of buffering queries forever.
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 });
  return mongoose.connection;
}

async function disconnectMongo() {
  await mongoose.disconnect();
}

module.exports = { connectMongo, disconnectMongo };
