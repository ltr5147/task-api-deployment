const bcrypt = require('bcryptjs');
const { createDatabase } = require('./setup');
async function seed(database) {
  const { sequelize, User, Task } = database;
  await sequelize.sync();
  if (process.env.NODE_ENV === 'production') {
    console.log('Production: tables ready; public demo account skipped. Register your own account.');
    return;
  }
  await sequelize.transaction(async transaction => {
    const [user, created] = await User.findOrCreate({ where: { email: 'logan@example.com' }, defaults: { name: 'Logan', password: await bcrypt.hash('DemoPassword123!', 12) }, transaction });
    if (created) await Task.bulkCreate([{ title: 'Deploy the API', userId: user.id }, { title: 'Test protected routes', userId: user.id }], { transaction });
  });
  console.log('Development demo: logan@example.com / DemoPassword123!');
}
if (require.main === module) {
  const database = createDatabase();
  seed(database).catch(error => { console.error('Seed failed:', error.message); process.exitCode = 1; }).finally(() => database.sequelize.close());
}
module.exports = { seed };
