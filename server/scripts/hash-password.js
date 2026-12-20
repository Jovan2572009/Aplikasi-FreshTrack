/**
 * Helper CLI untuk membuat hash bcrypt password pengguna.
 * Penggunaan: npm run hash-password -- passwordAnda
 */
const bcrypt = require('bcryptjs');

const input = process.argv[2];
if (!input) {
  console.log('Penggunaan: npm run hash-password -- <password>');
  console.log('\nContoh hash default untuk 06_seed_data.sql:');
  const defaults = [
    ['admin', 'admin123'],
    ['gudang', 'gudang123'],
    ['kasir', 'kasir123'],
  ];
  for (const [user, pw] of defaults) {
    console.log(`${user} (${pw}) => ${bcrypt.hashSync(pw, 10)}`);
  }
  process.exit(0);
}

console.log(bcrypt.hashSync(input, 10));
