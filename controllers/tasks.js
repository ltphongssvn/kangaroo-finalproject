const Task = require('../models/Task');
const { StatusCodes } = require('http-status-codes');
const { NotFoundError, BadRequestError } = require('../errors');

const getAllTasks = async (req, res) => {
  const { status, priority, sort, fields, page, limit } = req.query;
  const queryObject = { createdBy: req.user.userId };

  if (status && status !== 'all') {
    queryObject.status = status;
  }
  
  if (priority && priority !== 'all') {
    queryObject.priority = priority;
  }

  let result = Task.find(queryObject);

  if (sort) {
    const sortList = sort.split(',').join(' ');
    result = result.sort(sortList);
  } else {
    result = result.sort('-createdAt');
  }

  if (fields) {
    const fieldsList = fields.split(',').join(' ');
    result = result.select(fieldsList);
  }

  const pageNumber = Number(page) || 1;
  const limitNumber = Number(limit) || 10;
  const skip = (pageNumber - 1) * limitNumber;

  result = result.skip(skip).limit(limitNumber);

  const tasks = await result;
  const totalTasks = await Task.countDocuments(queryObject);
  const numOfPages = Math.ceil(totalTasks / limitNumber);

  res.status(StatusCodes.OK).json({ 
    tasks, 
    totalTasks, 
    numOfPages,
    currentPage: pageNumber 
  });
};

const getTask = async (req, res) => {
  const { user: { userId }, params: { id: taskId } } = req;

  const task = await Task.findOne({
    _id: taskId,
    createdBy: userId,
  });
  
  if (!task) {
    throw new NotFoundError(`No task with id ${taskId}`);
  }
  
  res.status(StatusCodes.OK).json({ task });
};

const createTask = async (req, res) => {
  req.body.createdBy = req.user.userId;
  const task = await Task.create(req.body);
  res.status(StatusCodes.CREATED).json({ task });
};

const updateTask = async (req, res) => {
  const {
    body: { title, description, status, priority, dueDate, completed },
    user: { userId },
    params: { id: taskId },
  } = req;

  if (title === '' || description === '') {
    throw new BadRequestError('Title and description fields cannot be empty');
  }

  const task = await Task.findOneAndUpdate(
    { _id: taskId, createdBy: userId },
    req.body,
    { new: true, runValidators: true }
  );
  
  if (!task) {
    throw new NotFoundError(`No task with id ${taskId}`);
  }
  
  res.status(StatusCodes.OK).json({ task });
};

const deleteTask = async (req, res) => {
  const { user: { userId }, params: { id: taskId } } = req;

  const task = await Task.findOneAndDelete({
    _id: taskId,
    createdBy: userId,
  });
  
  if (!task) {
    throw new NotFoundError(`No task with id ${taskId}`);
  }
  
  res.status(StatusCodes.OK).json({ message: 'Task deleted successfully' });
};

const getTaskStats = async (req, res) => {
  const { userId } = req.user;
  const mongoose = require('mongoose');

  const stats = await Task.aggregate([
    { $match: { createdBy: mongoose.Types.ObjectId(userId) } },
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);

  const taskStats = stats.reduce((acc, curr) => {
    const { _id: status, count } = curr;
    acc[status] = count;
    return acc;
  }, {});

  const defaultStats = {
    pending: taskStats.pending || 0,
    'in-progress': taskStats['in-progress'] || 0,
    completed: taskStats.completed || 0,
  };

  res.status(StatusCodes.OK).json({ defaultStats });
};

module.exports = {
  createTask,
  deleteTask,
  getAllTasks,
  updateTask,
  getTask,
  getTaskStats,
};