// termdeck – Zugangsdaten unkenntlich machen, bevor etwas dauerhaft gespeichert wird. Lieber einmal zu viel als einmal zu wenig.
const R = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(?:-----END [A-Z ]*PRIVATE KEY-----|$)/g, '[Schlüssel entfernt]'],
  [/\b(?:sk|pk|rk)[-_](?:ant-|proj-|live_|test_)?[A-Za-z0-9_-]{16,}/g, '[Schlüssel entfernt]'], [/\b(?:gh[pousr]_|github_pat_|glpat-|xox[abprs]-|AKIA|ASIA|AIza|GOCSPX-|ya29\.|EAA)[A-Za-z0-9_\-./]{12,}/g, '[Schlüssel entfernt]'],
  [/\beyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]+)?/g, '[Schlüssel entfernt]'], [/\b(Bearer|Basic)\s+[A-Za-z0-9+/_.=-]{12,}/g, '$1 [entfernt]'], [/([a-z][a-z0-9+.-]*:\/\/[^\s:/@]+:)[^\s@/]+@/gi, '$1[entfernt]@'],
  [/((?:pass(?:wor[dt])?|kennwort|passphrase|secret|token|api[-_ ]?(?:key|schlüssel)|schlüssel|client[-_ ]?secret|zugangscode|[A-Z0-9_]*(?:PASSWORD|SECRET|TOKEN|API_KEY))["'“”]?\s*(?:[:=]|\bist\b|\blautet\b|\bheißt\b)\s*["'„“`]?)(?!\[|\$|<|nicht\b|kein|in\b|im\b|noch\b|gültig|abgelaufen|falsch|richtig|geändert|gespeichert|da\b|der\b|die\b|das\b|ein)([^\s"'“”`,;]{4,})/gi, '$1[entfernt]'],
  [/((?:\bPIN|\bTAN|Geheimzahl|Einmalcode|Bestätigungscode)\s*(?:[:=]|ist|lautet)?\s*)\d{4,8}\b/gi, '$1[entfernt]'], [/\b[A-Z]{2}\d{2}(?:[ ]?\d{4}){4}(?:[ ]?\d{1,2})?\b/g, '[Kontonummer entfernt]'],
];
module.exports = (t) => R.reduce((s, [r, w]) => s.replace(r, w), String(t ?? ''));
