const fs = require('fs');
const content = fs.readFileSync('C:\\Users\\MY COMPUTER\\OneDrive\\Desktop\\ecommers site\\client\\app\\admin\\combos\\create\\page.tsx', 'utf8');
const lines = content.split('\n');
lines.forEach((line, i) => {
  if (line.includes('/') && line.includes('g') && (line.includes('replace') || line.includes('test') || line.includes('match'))) console.log(i+1, line.trim());
});