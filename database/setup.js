require('dotenv').config();
const path = require('node:path');
const { Sequelize, DataTypes } = require('sequelize');
function createDatabase(storage = path.resolve(__dirname, '..', process.env.DB_NAME || 'tasks.db')) {
  const sequelize = new Sequelize({ dialect: 'sqlite', storage, logging: false });
  const User = sequelize.define('User', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    name: { type: DataTypes.STRING, allowNull: false },
    email: { type: DataTypes.STRING, allowNull: false, unique: true, validate: { isEmail: true } },
    password: { type: DataTypes.STRING, allowNull: false }
  });
  const Task = sequelize.define('Task', {
    id: { type: DataTypes.INTEGER, primaryKey: true, autoIncrement: true },
    title: { type: DataTypes.STRING, allowNull: false },
    description: { type: DataTypes.TEXT, allowNull: false, defaultValue: '' },
    completed: { type: DataTypes.BOOLEAN, allowNull: false, defaultValue: false }
  });
  User.hasMany(Task, { foreignKey: { name: 'userId', allowNull: false }, onDelete: 'CASCADE' });
  Task.belongsTo(User, { foreignKey: 'userId' });
  return { sequelize, User, Task };
}
if (require.main === module) {
  const database = createDatabase();
  (async () => {
    try { await database.sequelize.authenticate(); await database.sequelize.sync(); console.log('Database ready.'); }
    catch (error) { console.error('Setup failed:', error.message); process.exitCode = 1; }
    finally { await database.sequelize.close(); }
  })();
}
module.exports = { createDatabase };
