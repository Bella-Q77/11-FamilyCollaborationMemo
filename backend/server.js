const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');
const session = require('express-session');

const app = express();
const PORT = process.env.PORT || 3001;

app.use(cors({
  origin: true,
  credentials: true
}));
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));

const sessionStore = {};

app.use(session({
  secret: 'family-event-book-secret-key-2026',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: process.env.NODE_ENV === 'production',
    maxAge: 24 * 60 * 60 * 1000,
    sameSite: 'lax',
    httpOnly: true
  },
  genid: function(req) {
    return uuidv4();
  }
}));

const dataDir = path.join(__dirname, 'data');

const readDataFile = (filename) => {
  const filePath = path.join(dataDir, filename);
  try {
    const data = fs.readFileSync(filePath, 'utf8');
    return JSON.parse(data);
  } catch (err) {
    console.error(`Error reading ${filename}:`, err);
    return filename.includes('users') ? { users: [] } : { [filename.replace('.json', '')]: [] };
  }
};

const writeDataFile = (filename, data) => {
  const filePath = path.join(dataDir, filename);
  try {
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2), 'utf8');
    return true;
  } catch (err) {
    console.error(`Error writing ${filename}:`, err);
    return false;
  }
};

const authMiddleware = (req, res, next) => {
  if (req.session && req.session.userId) {
    next();
  } else {
    res.status(401).json({ error: '未登录，请先登录' });
  }
};

app.post('/api/auth/login', async (req, res) => {
  try {
    const { username, password } = req.body;
    const usersData = readDataFile('users.json');
    const user = usersData.users.find(u => u.username === username);

    if (!user) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    if (user.password !== password) {
      return res.status(401).json({ error: '用户名或密码错误' });
    }

    const sessionId = uuidv4();
    req.session.userId = user.id;
    req.session.username = user.username;
    req.session.role = user.role;
    req.session.sessionId = sessionId;

    const sessionsData = readDataFile('sessions.json');
    sessionsData.sessions.push({
      id: sessionId,
      userId: user.id,
      username: user.username,
      role: user.role,
      createdAt: new Date().toISOString(),
      expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString()
    });
    writeDataFile('sessions.json', sessionsData);

    res.json({
      message: '登录成功',
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      },
      sessionId: sessionId
    });
  } catch (error) {
    console.error('登录错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.post('/api/auth/logout', authMiddleware, (req, res) => {
  try {
    const sessionsData = readDataFile('sessions.json');
    const sessionIndex = sessionsData.sessions.findIndex(s => s.id === req.session.sessionId);
    if (sessionIndex !== -1) {
      sessionsData.sessions.splice(sessionIndex, 1);
      writeDataFile('sessions.json', sessionsData);
    }

    req.session.destroy(err => {
      if (err) {
        return res.status(500).json({ error: '登出失败' });
      }
      res.json({ message: '登出成功' });
    });
  } catch (error) {
    console.error('登出错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.get('/api/auth/check', authMiddleware, (req, res) => {
  const usersData = readDataFile('users.json');
  const user = usersData.users.find(u => u.id === req.session.userId);

  if (user) {
    res.json({
      loggedIn: true,
      user: {
        id: user.id,
        username: user.username,
        role: user.role
      }
    });
  } else {
    res.status(401).json({ loggedIn: false, error: '用户不存在' });
  }
});

app.get('/api/users', authMiddleware, (req, res) => {
  const usersData = readDataFile('users.json');
  const users = usersData.users.map(u => ({
    id: u.id,
    username: u.username,
    role: u.role
  }));
  res.json(users);
});

app.post('/api/expenses', authMiddleware, (req, res) => {
  try {
    const { amount, description, category, date } = req.body;
    const userId = req.session.userId;
    const username = req.session.username;
    const role = req.session.role;

    if (!amount || !description) {
      return res.status(400).json({ error: '金额和描述为必填项' });
    }

    const expensesData = readDataFile('expenses.json');
    const newExpense = {
      id: uuidv4(),
      userId: userId,
      username: username,
      role: role,
      amount: parseFloat(amount),
      description: description,
      category: category || '其他',
      date: date || new Date().toISOString().split('T')[0],
      createdAt: new Date().toISOString()
    };

    expensesData.expenses.push(newExpense);
    writeDataFile('expenses.json', expensesData);

    res.status(201).json(newExpense);
  } catch (error) {
    console.error('添加消费记录错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.get('/api/expenses', authMiddleware, (req, res) => {
  try {
    const { startDate, endDate, userId } = req.query;
    const expensesData = readDataFile('expenses.json');
    let expenses = expensesData.expenses;

    if (userId) {
      expenses = expenses.filter(e => e.userId === userId);
    }

    if (startDate) {
      expenses = expenses.filter(e => e.date >= startDate);
    }

    if (endDate) {
      expenses = expenses.filter(e => e.date <= endDate);
    }

    expenses.sort((a, b) => new Date(b.date) - new Date(a.date));

    res.json(expenses);
  } catch (error) {
    console.error('获取消费记录错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.get('/api/expenses/:id', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const expensesData = readDataFile('expenses.json');
    const expense = expensesData.expenses.find(e => e.id === id);

    if (!expense) {
      return res.status(404).json({ error: '消费记录不存在' });
    }

    res.json(expense);
  } catch (error) {
    console.error('获取消费记录错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.put('/api/expenses/:id', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const { amount, description, category, date } = req.body;
    const expensesData = readDataFile('expenses.json');
    const expenseIndex = expensesData.expenses.findIndex(e => e.id === id);

    if (expenseIndex === -1) {
      return res.status(404).json({ error: '消费记录不存在' });
    }

    const originalExpense = expensesData.expenses[expenseIndex];

    if (originalExpense.userId !== req.session.userId) {
      return res.status(403).json({ error: '无权修改他人的消费记录' });
    }

    if (amount !== undefined) originalExpense.amount = parseFloat(amount);
    if (description !== undefined) originalExpense.description = description;
    if (category !== undefined) originalExpense.category = category;
    if (date !== undefined) originalExpense.date = date;
    originalExpense.updatedAt = new Date().toISOString();

    writeDataFile('expenses.json', expensesData);

    res.json(originalExpense);
  } catch (error) {
    console.error('更新消费记录错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.delete('/api/expenses/:id', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const expensesData = readDataFile('expenses.json');
    const expenseIndex = expensesData.expenses.findIndex(e => e.id === id);

    if (expenseIndex === -1) {
      return res.status(404).json({ error: '消费记录不存在' });
    }

    const expense = expensesData.expenses[expenseIndex];

    if (expense.userId !== req.session.userId) {
      return res.status(403).json({ error: '无权删除他人的消费记录' });
    }

    expensesData.expenses.splice(expenseIndex, 1);
    writeDataFile('expenses.json', expensesData);

    res.json({ message: '消费记录已删除' });
  } catch (error) {
    console.error('删除消费记录错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.post('/api/schedules', authMiddleware, (req, res) => {
  try {
    const { title, description, assignedTo, date, time, isRecurring } = req.body;
    const creatorId = req.session.userId;
    const creatorName = req.session.username;
    const creatorRole = req.session.role;

    if (!title || !assignedTo) {
      return res.status(400).json({ error: '标题和接收人为必填项' });
    }

    const schedulesData = readDataFile('schedules.json');
    const newSchedule = {
      id: uuidv4(),
      creatorId: creatorId,
      creatorName: creatorName,
      creatorRole: creatorRole,
      assignedTo: assignedTo,
      title: title,
      description: description || '',
      date: date || new Date().toISOString().split('T')[0],
      time: time || '',
      isRecurring: isRecurring || false,
      status: 'pending',
      createdAt: new Date().toISOString()
    };

    schedulesData.schedules.push(newSchedule);
    writeDataFile('schedules.json', schedulesData);

    res.status(201).json(newSchedule);
  } catch (error) {
    console.error('添加日程提醒错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.get('/api/schedules', authMiddleware, (req, res) => {
  try {
    const { startDate, endDate, status, assignedTo, creatorId } = req.query;
    const schedulesData = readDataFile('schedules.json');
    let schedules = schedulesData.schedules;

    if (assignedTo) {
      schedules = schedules.filter(s => s.assignedTo === assignedTo);
    }

    if (creatorId) {
      schedules = schedules.filter(s => s.creatorId === creatorId);
    }

    if (startDate) {
      schedules = schedules.filter(s => s.date >= startDate);
    }

    if (endDate) {
      schedules = schedules.filter(s => s.date <= endDate);
    }

    if (status) {
      schedules = schedules.filter(s => s.status === status);
    }

    schedules.sort((a, b) => {
      const dateCompare = new Date(a.date) - new Date(b.date);
      if (dateCompare !== 0) return dateCompare;
      if (a.time && b.time) return a.time.localeCompare(b.time);
      return 0;
    });

    res.json(schedules);
  } catch (error) {
    console.error('获取日程提醒错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.get('/api/schedules/:id', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const schedulesData = readDataFile('schedules.json');
    const schedule = schedulesData.schedules.find(s => s.id === id);

    if (!schedule) {
      return res.status(404).json({ error: '日程提醒不存在' });
    }

    res.json(schedule);
  } catch (error) {
    console.error('获取日程提醒错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.put('/api/schedules/:id', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const { title, description, assignedTo, date, time, isRecurring, status } = req.body;
    const schedulesData = readDataFile('schedules.json');
    const scheduleIndex = schedulesData.schedules.findIndex(s => s.id === id);

    if (scheduleIndex === -1) {
      return res.status(404).json({ error: '日程提醒不存在' });
    }

    const originalSchedule = schedulesData.schedules[scheduleIndex];

    if (originalSchedule.creatorId !== req.session.userId) {
      return res.status(403).json({ error: '无权修改他人创建的日程提醒' });
    }

    if (title !== undefined) originalSchedule.title = title;
    if (description !== undefined) originalSchedule.description = description;
    if (assignedTo !== undefined) originalSchedule.assignedTo = assignedTo;
    if (date !== undefined) originalSchedule.date = date;
    if (time !== undefined) originalSchedule.time = time;
    if (isRecurring !== undefined) originalSchedule.isRecurring = isRecurring;
    if (status !== undefined) originalSchedule.status = status;
    originalSchedule.updatedAt = new Date().toISOString();

    writeDataFile('schedules.json', schedulesData);

    res.json(originalSchedule);
  } catch (error) {
    console.error('更新日程提醒错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.put('/api/schedules/:id/status', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const { status } = req.body;
    const schedulesData = readDataFile('schedules.json');
    const scheduleIndex = schedulesData.schedules.findIndex(s => s.id === id);

    if (scheduleIndex === -1) {
      return res.status(404).json({ error: '日程提醒不存在' });
    }

    const schedule = schedulesData.schedules[scheduleIndex];

    if (schedule.assignedTo !== req.session.userId && schedule.creatorId !== req.session.userId) {
      return res.status(403).json({ error: '无权修改此日程的状态' });
    }

    schedule.status = status || 'completed';
    schedule.completedAt = new Date().toISOString();

    writeDataFile('schedules.json', schedulesData);

    res.json(schedule);
  } catch (error) {
    console.error('更新日程状态错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.delete('/api/schedules/:id', authMiddleware, (req, res) => {
  try {
    const { id } = req.params;
    const schedulesData = readDataFile('schedules.json');
    const scheduleIndex = schedulesData.schedules.findIndex(s => s.id === id);

    if (scheduleIndex === -1) {
      return res.status(404).json({ error: '日程提醒不存在' });
    }

    const schedule = schedulesData.schedules[scheduleIndex];

    if (schedule.creatorId !== req.session.userId) {
      return res.status(403).json({ error: '无权删除他人创建的日程提醒' });
    }

    schedulesData.schedules.splice(scheduleIndex, 1);
    writeDataFile('schedules.json', schedulesData);

    res.json({ message: '日程提醒已删除' });
  } catch (error) {
    console.error('删除日程提醒错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.get('/api/summary', authMiddleware, (req, res) => {
  try {
    const { startDate, endDate } = req.query;

    const expensesData = readDataFile('expenses.json');
    const schedulesData = readDataFile('schedules.json');
    const usersData = readDataFile('users.json');

    let expenses = expensesData.expenses;
    let schedules = schedulesData.schedules;

    if (startDate) {
      expenses = expenses.filter(e => e.date >= startDate);
      schedules = schedules.filter(s => s.date >= startDate);
    }

    if (endDate) {
      expenses = expenses.filter(e => e.date <= endDate);
      schedules = schedules.filter(s => s.date <= endDate);
    }

    const usersMap = {};
    usersData.users.forEach(u => {
      usersMap[u.id] = u;
    });

    const userExpenses = {};
    const userSchedules = {};

    usersData.users.forEach(u => {
      userExpenses[u.id] = {
        userId: u.id,
        username: u.username,
        role: u.role,
        totalAmount: 0,
        expenseCount: 0,
        expenses: []
      };

      userSchedules[u.id] = {
        userId: u.id,
        username: u.username,
        role: u.role,
        totalSchedules: 0,
        pendingSchedules: 0,
        completedSchedules: 0,
        schedules: []
      };
    });

    expenses.forEach(expense => {
      if (userExpenses[expense.userId]) {
        userExpenses[expense.userId].totalAmount += expense.amount;
        userExpenses[expense.userId].expenseCount += 1;
        userExpenses[expense.userId].expenses.push(expense);
      }
    });

    schedules.forEach(schedule => {
      if (userSchedules[schedule.assignedTo]) {
        userSchedules[schedule.assignedTo].totalSchedules += 1;
        userSchedules[schedule.assignedTo].schedules.push(schedule);
        
        if (schedule.status === 'completed') {
          userSchedules[schedule.assignedTo].completedSchedules += 1;
        } else {
          userSchedules[schedule.assignedTo].pendingSchedules += 1;
        }
      }
    });

    const totalExpenseAmount = Object.values(userExpenses).reduce((sum, u) => sum + u.totalAmount, 0);
    const totalExpenseCount = expenses.length;
    const totalSchedulesCount = schedules.length;
    const totalPendingSchedules = schedules.filter(s => s.status === 'pending').length;
    const totalCompletedSchedules = schedules.filter(s => s.status === 'completed').length;

    const categorySummary = {};
    expenses.forEach(expense => {
      if (!categorySummary[expense.category]) {
        categorySummary[expense.category] = {
          category: expense.category,
          totalAmount: 0,
          count: 0
        };
      }
      categorySummary[expense.category].totalAmount += expense.amount;
      categorySummary[expense.category].count += 1;
    });

    const dailySummary = {};
    expenses.forEach(expense => {
      if (!dailySummary[expense.date]) {
        dailySummary[expense.date] = {
          date: expense.date,
          totalAmount: 0,
          expenseCount: 0,
          scheduleCount: 0
        };
      }
      dailySummary[expense.date].totalAmount += expense.amount;
      dailySummary[expense.date].expenseCount += 1;
    });

    schedules.forEach(schedule => {
      if (!dailySummary[schedule.date]) {
        dailySummary[schedule.date] = {
          date: schedule.date,
          totalAmount: 0,
          expenseCount: 0,
          scheduleCount: 0
        };
      }
      dailySummary[schedule.date].scheduleCount += 1;
    });

    const dailySummaryArray = Object.values(dailySummary).sort((a, b) => 
      new Date(a.date) - new Date(b.date)
    );

    res.json({
      period: {
        startDate: startDate || '全部',
        endDate: endDate || '全部'
      },
      overall: {
        totalExpenseAmount: totalExpenseAmount,
        totalExpenseCount: totalExpenseCount,
        totalSchedulesCount: totalSchedulesCount,
        totalPendingSchedules: totalPendingSchedules,
        totalCompletedSchedules: totalCompletedSchedules
      },
      userExpenses: Object.values(userExpenses),
      userSchedules: Object.values(userSchedules),
      categorySummary: Object.values(categorySummary),
      dailySummary: dailySummaryArray
    });
  } catch (error) {
    console.error('获取汇总数据错误:', error);
    res.status(500).json({ error: '服务器错误' });
  }
});

app.listen(PORT, () => {
  console.log(`家庭事件记录簿后端服务运行在 http://localhost:${PORT}`);
  console.log(`API 端点: http://localhost:${PORT}/api`);
});
