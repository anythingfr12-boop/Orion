'use strict';

const Embed = require('./embedBuilder');
const { MessageFlags } = require('discord.js');

/**
 * Validates required parameters for prefix commands
 * @param {Object} options - Validation options
 * @param {Array} options.required - Required parameter names
 * @param {Array} options.args - User-provided arguments
 * @param {String} options.prefix - Command prefix
 * @param {String} options.cmdName - Command name
 */
function validatePrefixArgs(options) {
  const { required = [], args = [], prefix = '!', cmdName = '' } = options;
  
  if (required.length === 0) return { valid: true };

  const missing = required.slice(0, args.length ? undefined : 1);
  if (missing.length > args.length) {
    return {
      valid: false,
      error: Embed.error(
        'Missing Arguments',
        `**Command:** \`${prefix}${cmdName}\`\n\n` +
        `**Required:** ${required.map(r => `\`<${r}>\``).join(' ')}\n\n` +
        `**Example:** \`${prefix}${cmdName} ${required.join(' ')}\``,
      ),
    };
  }

  return { valid: true };
}

module.exports = { validatePrefixArgs };
