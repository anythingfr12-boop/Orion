'use strict';
const { Schema, model } = require('mongoose');
module.exports = model('DeployState', new Schema({ key: { type: String, unique: true }, value: String }));
