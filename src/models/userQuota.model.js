import { DataTypes } from 'sequelize';

export default (sequelize) => {
  const UserQuota = sequelize.define('UserQuota', {
    userId: {
      type: DataTypes.INTEGER,
      allowNull: false,
      unique: true
    },
    resourceLimit: {
      type: DataTypes.INTEGER,
      defaultValue: 1000, // Total resource units per day/month
      comment: 'Max resource units allowed'
    },
    resourceUsed: {
      type: DataTypes.INTEGER,
      defaultValue: 0
    },
    resetDate: {
      type: DataTypes.DATE,
      defaultValue: DataTypes.NOW
    }
  });

  return UserQuota;
};
