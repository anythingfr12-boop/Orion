// ─────────────────────────────────────────────
//   utils/logger.js — Colored Console Logger
// ─────────────────────────────────────────────
'use strict';

const chalk = require('chalk');

const timestamp = () => new Date().toLocaleTimeString('en-US', { hour12: false });

const logger = {
  info:    (msg) => console.log(chalk.cyan(`[${timestamp()}] [INFO]  `) + msg),
  success: (msg) => console.log(chalk.green(`[${timestamp()}] [OK]    `) + msg),
  warn:    (msg) => console.warn(chalk.yellow(`[${timestamp()}] [WARN]  `) + msg),
  error:   (msg, err) => {
    console.error(chalk.red(`[${timestamp()}] [ERROR] `) + msg);
    if (err) console.error(chalk.red(err.stack || err));
  },
  event:   (msg) => console.log(chalk.magenta(`[${timestamp()}] [EVENT] `) + msg),
  cmd:     (msg) => console.log(chalk.blue(`[${timestamp()}] [CMD]   `) + msg),
  db:      (msg) => console.log(chalk.yellow(`[${timestamp()}] [DB]    `) + msg),
  ready:   (msg) => console.log(chalk.greenBright(`[${timestamp()}] [READY] `) + msg),
};

module.exports = logger;
