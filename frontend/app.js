const API_BASE_URL = 'http://localhost:3001/api';

class FamilyEventBook {
    constructor() {
        this.currentUser = null;
        this.expenses = [];
        this.schedules = [];
        this.users = [];
        this.init();
    }

    init() {
        this.bindEvents();
        this.checkLoginStatus();
    }

    bindEvents() {
        document.getElementById('login-form').addEventListener('submit', (e) => this.handleLogin(e));
        document.getElementById('logout-btn').addEventListener('click', () => this.handleLogout());
        
        document.querySelectorAll('[data-page]').forEach(link => {
            link.addEventListener('click', (e) => this.navigateTo(e.target.closest('[data-page]').dataset.page));
        });

        document.getElementById('save-expense-btn').addEventListener('click', () => this.saveExpense());
        document.getElementById('save-schedule-btn').addEventListener('click', () => this.saveSchedule());
        
        document.getElementById('filter-expenses-btn').addEventListener('click', () => this.filterExpenses());
        document.getElementById('filter-schedules-btn').addEventListener('click', () => this.filterSchedules());
        document.getElementById('refresh-summary-btn').addEventListener('click', () => this.loadSummary());

        document.getElementById('expense-date').valueAsDate = new Date();
        document.getElementById('schedule-date').valueAsDate = new Date();

        const today = new Date();
        const firstDay = new Date(today.getFullYear(), today.getMonth(), 1);
        const lastDay = new Date(today.getFullYear(), today.getMonth() + 1, 0);

        document.getElementById('expense-start-date').valueAsDate = firstDay;
        document.getElementById('expense-end-date').valueAsDate = lastDay;
        document.getElementById('schedule-start-date').valueAsDate = firstDay;
        document.getElementById('schedule-end-date').valueAsDate = lastDay;
        document.getElementById('summary-start-date').valueAsDate = firstDay;
        document.getElementById('summary-end-date').valueAsDate = lastDay;
    }

    async apiRequest(endpoint, options = {}) {
        const url = `${API_BASE_URL}${endpoint}`;
        const defaultOptions = {
            credentials: 'include',
            headers: {
                'Content-Type': 'application/json',
            },
            ...options
        };

        if (options.body) {
            defaultOptions.body = JSON.stringify(options.body);
        }

        try {
            const response = await fetch(url, defaultOptions);
            const data = await response.json();
            
            if (!response.ok) {
                throw new Error(data.error || '请求失败');
            }
            
            return data;
        } catch (error) {
            console.error('API请求错误:', error);
            throw error;
        }
    }

    async checkLoginStatus() {
        try {
            const data = await this.apiRequest('/auth/check');
            if (data.loggedIn) {
                this.currentUser = data.user;
                this.showMainPage();
                await this.loadUserData();
            } else {
                this.showLoginPage();
            }
        } catch (error) {
            this.showLoginPage();
        }
    }

    showLoginPage() {
        document.getElementById('login-page').classList.remove('d-none');
        document.getElementById('main-page').classList.add('d-none');
    }

    showMainPage() {
        document.getElementById('login-page').classList.add('d-none');
        document.getElementById('main-page').classList.remove('d-none');
        document.getElementById('current-user').textContent = this.currentUser.role;
    }

    async handleLogin(e) {
        e.preventDefault();
        
        const username = document.getElementById('username').value;
        const password = document.getElementById('password').value;
        const errorEl = document.getElementById('login-error');
        const loginBtn = document.getElementById('login-btn');

        errorEl.classList.add('d-none');
        loginBtn.disabled = true;
        loginBtn.innerHTML = '<span class="spinner-border spinner-border-sm"></span> 登录中...';

        try {
            const data = await this.apiRequest('/auth/login', {
                method: 'POST',
                body: { username, password }
            });

            this.currentUser = data.user;
            this.showMainPage();
            await this.loadUserData();
            
        } catch (error) {
            errorEl.textContent = error.message;
            errorEl.classList.remove('d-none');
        } finally {
            loginBtn.disabled = false;
            loginBtn.innerHTML = '<i class="bi bi-box-arrow-in-right"></i> 登录';
        }
    }

    async handleLogout() {
        try {
            await this.apiRequest('/auth/logout', { method: 'POST' });
            this.currentUser = null;
            this.showLoginPage();
        } catch (error) {
            console.error('登出错误:', error);
        }
    }

    async loadUserData() {
        await Promise.all([
            this.loadUsers(),
            this.loadExpenses(),
            this.loadSchedules(),
            this.loadDashboard(),
            this.loadSummary()
        ]);
    }

    async loadUsers() {
        try {
            this.users = await this.apiRequest('/users');
            this.populateUserSelects();
        } catch (error) {
            console.error('加载用户列表失败:', error);
        }
    }

    populateUserSelects() {
        const assignedToSelect = document.getElementById('schedule-assigned-to');
        const expenseUserFilter = document.getElementById('expense-user-filter');
        
        const createOption = (user, text) => {
            const option = document.createElement('option');
            option.value = user.id;
            option.textContent = text;
            return option;
        };

        assignedToSelect.innerHTML = '<option value="">请选择接收人</option>';
        expenseUserFilter.innerHTML = '<option value="">全部成员</option>';

        this.users.forEach(user => {
            assignedToSelect.appendChild(createOption(user, user.role));
            expenseUserFilter.appendChild(createOption(user, user.role));
        });
    }

    navigateTo(page) {
        document.querySelectorAll('[data-page]').forEach(link => {
            link.classList.remove('active');
            if (link.dataset.page === page) {
                link.classList.add('active');
            }
        });

        document.querySelectorAll('.page-content').forEach(p => p.classList.add('d-none'));
        document.getElementById(`${page}-page`).classList.remove('d-none');

        if (page === 'expenses') {
            this.filterExpenses();
        } else if (page === 'schedules') {
            this.filterSchedules();
        } else if (page === 'summary') {
            this.loadSummary();
        } else if (page === 'dashboard') {
            this.loadDashboard();
        }
    }

    async loadExpenses() {
        try {
            this.expenses = await this.apiRequest('/expenses');
        } catch (error) {
            console.error('加载消费记录失败:', error);
        }
    }

    async loadSchedules() {
        try {
            this.schedules = await this.apiRequest('/schedules');
        } catch (error) {
            console.error('加载日程提醒失败:', error);
        }
    }

    async loadDashboard() {
        const today = new Date().toISOString().split('T')[0];
        const firstDay = new Date(new Date().getFullYear(), new Date().getMonth(), 1).toISOString().split('T')[0];
        const lastDay = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).toISOString().split('T')[0];

        try {
            const allExpenses = await this.apiRequest(`/expenses?startDate=${firstDay}&endDate=${lastDay}`);
            
            const todayExpenses = allExpenses.filter(e => e.date === today);
            const todayTotal = todayExpenses.reduce((sum, e) => sum + e.amount, 0);
            document.getElementById('today-expense').textContent = `¥${todayTotal.toFixed(2)}`;

            const monthTotal = allExpenses.reduce((sum, e) => sum + e.amount, 0);
            document.getElementById('month-expense').textContent = `¥${monthTotal.toFixed(2)}`;

            const recentExpensesEl = document.getElementById('recent-expenses');
            const sortedExpenses = [...allExpenses].sort((a, b) => new Date(b.date) - new Date(a.date)).slice(0, 5);

            if (sortedExpenses.length === 0) {
                recentExpensesEl.innerHTML = '<p class="text-muted text-center">暂无消费记录</p>';
            } else {
                recentExpensesEl.innerHTML = sortedExpenses.map(expense => `
                    <div class="list-group-item d-flex justify-content-between align-items-center">
                        <div>
                            <strong>${expense.description}</strong>
                            <div class="text-muted small">${expense.role} · ${expense.date}</div>
                        </div>
                        <span class="badge bg-primary rounded-pill">¥${expense.amount.toFixed(2)}</span>
                    </div>
                `).join('');
            }

        } catch (error) {
            console.error('加载仪表盘消费数据失败:', error);
        }

        try {
            const allSchedules = await this.apiRequest('/schedules');
            
            const pendingSchedules = allSchedules.filter(s => s.status === 'pending');
            const completedSchedules = allSchedules.filter(s => s.status === 'completed');

            document.getElementById('pending-schedules').textContent = pendingSchedules.length;
            document.getElementById('completed-schedules').textContent = completedSchedules.length;

            const recentSchedulesEl = document.getElementById('recent-schedules');
            const myPendingSchedules = pendingSchedules
                .filter(s => s.assignedTo === this.currentUser.id)
                .slice(0, 5);

            if (myPendingSchedules.length === 0) {
                recentSchedulesEl.innerHTML = '<p class="text-muted text-center">暂无待办日程</p>';
            } else {
                recentSchedulesEl.innerHTML = myPendingSchedules.map(schedule => `
                    <div class="list-group-item d-flex justify-content-between align-items-center">
                        <div>
                            <strong>${schedule.title}</strong>
                            <div class="text-muted small">
                                ${schedule.creatorRole} 安排 · ${schedule.date} ${schedule.time || ''}
                            </div>
                        </div>
                        <button class="btn btn-sm btn-outline-success complete-schedule-btn" data-id="${schedule.id}">
                            <i class="bi bi-check-lg"></i>
                        </button>
                    </div>
                `).join('');

                document.querySelectorAll('.complete-schedule-btn').forEach(btn => {
                    btn.addEventListener('click', (e) => this.completeSchedule(e.target.closest('[data-id]').dataset.id));
                });
            }

        } catch (error) {
            console.error('加载仪表盘日程数据失败:', error);
        }
    }

    async filterExpenses() {
        const startDate = document.getElementById('expense-start-date').value;
        const endDate = document.getElementById('expense-end-date').value;
        const userId = document.getElementById('expense-user-filter').value;

        let url = '/expenses';
        const params = [];
        if (startDate) params.push(`startDate=${startDate}`);
        if (endDate) params.push(`endDate=${endDate}`);
        if (userId) params.push(`userId=${userId}`);

        if (params.length > 0) {
            url += `?${params.join('&')}`;
        }

        try {
            const expenses = await this.apiRequest(url);
            this.renderExpensesTable(expenses);
        } catch (error) {
            console.error('筛选消费记录失败:', error);
        }
    }

    renderExpensesTable(expenses) {
        const tbody = document.getElementById('expenses-table-body');
        
        if (expenses.length === 0) {
            tbody.innerHTML = '<tr><td colspan="6" class="text-center text-muted">暂无消费记录</td></tr>';
            return;
        }

        tbody.innerHTML = expenses.map(expense => `
            <tr>
                <td>${expense.date}</td>
                <td>
                    <span class="badge bg-secondary">${expense.role}</span>
                </td>
                <td><strong>¥${expense.amount.toFixed(2)}</strong></td>
                <td>${expense.description}</td>
                <td>
                    <span class="badge bg-info">${expense.category}</span>
                </td>
                <td>
                    ${expense.userId === this.currentUser.id ? `
                        <button class="btn btn-sm btn-outline-danger delete-expense-btn" data-id="${expense.id}">
                            <i class="bi bi-trash"></i>
                        </button>
                    ` : '-'}
                </td>
            </tr>
        `).join('');

        document.querySelectorAll('.delete-expense-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.deleteExpense(e.target.closest('[data-id]').dataset.id));
        });
    }

    async saveExpense() {
        const amount = document.getElementById('expense-amount').value;
        const description = document.getElementById('expense-description').value;
        const category = document.getElementById('expense-category').value;
        const date = document.getElementById('expense-date').value;

        if (!amount || !description) {
            alert('请填写金额和描述');
            return;
        }

        try {
            await this.apiRequest('/expenses', {
                method: 'POST',
                body: {
                    amount: parseFloat(amount),
                    description,
                    category,
                    date
                }
            });

            const modalEl = document.getElementById('add-expense-modal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();

            document.getElementById('add-expense-form').reset();
            document.getElementById('expense-date').valueAsDate = new Date();

            await this.loadExpenses();
            await this.loadDashboard();
            this.filterExpenses();

        } catch (error) {
            alert('保存失败: ' + error.message);
        }
    }

    async deleteExpense(id) {
        if (!confirm('确定要删除这条消费记录吗？')) return;

        try {
            await this.apiRequest(`/expenses/${id}`, {
                method: 'DELETE'
            });

            await this.loadExpenses();
            await this.loadDashboard();
            this.filterExpenses();

        } catch (error) {
            alert('删除失败: ' + error.message);
        }
    }

    async filterSchedules() {
        const startDate = document.getElementById('schedule-start-date').value;
        const endDate = document.getElementById('schedule-end-date').value;
        const status = document.getElementById('schedule-status-filter').value;

        let url = '/schedules';
        const params = [];
        if (startDate) params.push(`startDate=${startDate}`);
        if (endDate) params.push(`endDate=${endDate}`);
        if (status) params.push(`status=${status}`);

        if (params.length > 0) {
            url += `?${params.join('&')}`;
        }

        try {
            const schedules = await this.apiRequest(url);
            this.renderSchedulesList(schedules);
        } catch (error) {
            console.error('筛选日程提醒失败:', error);
        }
    }

    renderSchedulesList(schedules) {
        const container = document.getElementById('schedules-list');
        
        if (schedules.length === 0) {
            container.innerHTML = '<div class="col-12"><p class="text-muted text-center">暂无日程提醒</p></div>';
            return;
        }

        container.innerHTML = schedules.map(schedule => {
            const isCreator = schedule.creatorId === this.currentUser.id;
            const isAssigned = schedule.assignedTo === this.currentUser.id;
            const statusClass = schedule.status === 'completed' ? 'completed' : 'pending';
            const statusBadge = schedule.status === 'completed' 
                ? '<span class="badge bg-success">已完成</span>' 
                : '<span class="badge bg-warning text-dark">待办</span>';

            return `
                <div class="col-md-6 mb-3">
                    <div class="card schedule-card ${statusClass}">
                        <div class="card-body">
                            <div class="d-flex justify-content-between align-items-start mb-2">
                                <h5 class="card-title schedule-title mb-0">${schedule.title}</h5>
                                ${statusBadge}
                            </div>
                            <p class="card-text text-muted mb-2">${schedule.description || '无详细描述'}</p>
                            <div class="small text-muted mb-3">
                                <div><i class="bi bi-person-plus"></i> 创建者: ${schedule.creatorRole}</div>
                                <div><i class="bi bi-person-check"></i> 接收人: ${this.getUserRoleById(schedule.assignedTo)}</div>
                                <div><i class="bi bi-calendar3"></i> 日期: ${schedule.date}</div>
                                ${schedule.time ? `<div><i class="bi bi-clock"></i> 时间: ${schedule.time}</div>` : ''}
                                ${schedule.isRecurring ? `<div><i class="bi bi-arrow-repeat"></i> 重复日程</div>` : ''}
                            </div>
                            <div class="d-flex gap-2">
                                ${isAssigned && schedule.status === 'pending' ? `
                                    <button class="btn btn-sm btn-success complete-schedule-btn" data-id="${schedule.id}">
                                        <i class="bi bi-check-lg"></i> 标记完成
                                    </button>
                                ` : ''}
                                ${isCreator ? `
                                    <button class="btn btn-sm btn-outline-danger delete-schedule-btn" data-id="${schedule.id}">
                                        <i class="bi bi-trash"></i> 删除
                                    </button>
                                ` : ''}
                            </div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        document.querySelectorAll('.complete-schedule-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.completeSchedule(e.target.closest('[data-id]').dataset.id));
        });

        document.querySelectorAll('.delete-schedule-btn').forEach(btn => {
            btn.addEventListener('click', (e) => this.deleteSchedule(e.target.closest('[data-id]').dataset.id));
        });
    }

    getUserRoleById(userId) {
        const user = this.users.find(u => u.id === userId);
        return user ? user.role : '未知';
    }

    async saveSchedule() {
        const assignedTo = document.getElementById('schedule-assigned-to').value;
        const title = document.getElementById('schedule-title').value;
        const description = document.getElementById('schedule-description').value;
        const date = document.getElementById('schedule-date').value;
        const time = document.getElementById('schedule-time').value;
        const isRecurring = document.getElementById('schedule-recurring').checked;

        if (!assignedTo || !title) {
            alert('请选择接收人并填写标题');
            return;
        }

        try {
            await this.apiRequest('/schedules', {
                method: 'POST',
                body: {
                    assignedTo,
                    title,
                    description,
                    date,
                    time,
                    isRecurring
                }
            });

            const modalEl = document.getElementById('add-schedule-modal');
            const modal = bootstrap.Modal.getInstance(modalEl);
            modal.hide();

            document.getElementById('add-schedule-form').reset();
            document.getElementById('schedule-date').valueAsDate = new Date();

            await this.loadSchedules();
            await this.loadDashboard();
            this.filterSchedules();

        } catch (error) {
            alert('保存失败: ' + error.message);
        }
    }

    async completeSchedule(id) {
        try {
            await this.apiRequest(`/schedules/${id}/status`, {
                method: 'PUT',
                body: { status: 'completed' }
            });

            await this.loadSchedules();
            await this.loadDashboard();
            this.filterSchedules();

        } catch (error) {
            alert('操作失败: ' + error.message);
        }
    }

    async deleteSchedule(id) {
        if (!confirm('确定要删除这条日程提醒吗？')) return;

        try {
            await this.apiRequest(`/schedules/${id}`, {
                method: 'DELETE'
            });

            await this.loadSchedules();
            await this.loadDashboard();
            this.filterSchedules();

        } catch (error) {
            alert('删除失败: ' + error.message);
        }
    }

    async loadSummary() {
        const startDate = document.getElementById('summary-start-date').value;
        const endDate = document.getElementById('summary-end-date').value;

        let url = '/summary';
        const params = [];
        if (startDate) params.push(`startDate=${startDate}`);
        if (endDate) params.push(`endDate=${endDate}`);

        if (params.length > 0) {
            url += `?${params.join('&')}`;
        }

        try {
            const summary = await this.apiRequest(url);
            this.renderSummary(summary);
        } catch (error) {
            console.error('加载汇总数据失败:', error);
        }
    }

    renderSummary(summary) {
        document.getElementById('summary-total-expense').textContent = `¥${summary.overall.totalExpenseAmount.toFixed(2)}`;
        document.getElementById('summary-expense-count').textContent = summary.overall.totalExpenseCount;
        document.getElementById('summary-schedule-count').textContent = summary.overall.totalSchedulesCount;

        const completionRate = summary.overall.totalSchedulesCount > 0 
            ? Math.round((summary.overall.totalCompletedSchedules / summary.overall.totalSchedulesCount) * 100) 
            : 0;
        document.getElementById('summary-completion-rate').textContent = `${completionRate}%`;

        this.renderUserExpensesSummary(summary.userExpenses);
        this.renderCategorySummary(summary.categorySummary);
        this.renderUserSchedulesSummary(summary.userSchedules);
        this.renderDailySummary(summary.dailySummary);
    }

    renderUserExpensesSummary(userExpenses) {
        const container = document.getElementById('user-expenses-summary');
        
        if (userExpenses.length === 0 || userExpenses.every(u => u.expenseCount === 0)) {
            container.innerHTML = '<p class="text-muted text-center">暂无数据</p>';
            return;
        }

        const maxAmount = Math.max(...userExpenses.map(u => u.totalAmount));

        container.innerHTML = userExpenses.map(user => `
            <div class="summary-item">
                <div class="w-100">
                    <div class="d-flex justify-content-between mb-1">
                        <span class="summary-label">${user.role}</span>
                        <span class="summary-value">¥${user.totalAmount.toFixed(2)} (${user.expenseCount}笔)</span>
                    </div>
                    <div class="progress" style="height: 8px;">
                        <div class="progress-bar bg-primary" 
                             style="width: ${maxAmount > 0 ? (user.totalAmount / maxAmount * 100) : 0}%;">
                        </div>
                    </div>
                </div>
            </div>
        `).join('');
    }

    renderCategorySummary(categorySummary) {
        const container = document.getElementById('category-summary');
        
        if (categorySummary.length === 0) {
            container.innerHTML = '<p class="text-muted text-center">暂无数据</p>';
            return;
        }

        const maxAmount = Math.max(...categorySummary.map(c => c.totalAmount));

        container.innerHTML = categorySummary.map(category => `
            <div class="summary-item">
                <div class="w-100">
                    <div class="d-flex justify-content-between mb-1">
                        <span class="summary-label">${category.category}</span>
                        <span class="summary-value">¥${category.totalAmount.toFixed(2)} (${category.count}笔)</span>
                    </div>
                    <div class="progress" style="height: 8px;">
                        <div class="progress-bar bg-success" 
                             style="width: ${maxAmount > 0 ? (category.totalAmount / maxAmount * 100) : 0}%;">
                        </div>
                    </div>
                </div>
            </div>
        `).join('');
    }

    renderUserSchedulesSummary(userSchedules) {
        const container = document.getElementById('user-schedules-summary');
        
        if (userSchedules.length === 0 || userSchedules.every(u => u.totalSchedules === 0)) {
            container.innerHTML = '<p class="text-muted text-center">暂无数据</p>';
            return;
        }

        container.innerHTML = userSchedules.map(user => {
            const completionRate = user.totalSchedules > 0 
                ? Math.round((user.completedSchedules / user.totalSchedules) * 100) 
                : 0;

            return `
                <div class="summary-item">
                    <div class="w-100">
                        <div class="d-flex justify-content-between mb-1">
                            <span class="summary-label">${user.role}</span>
                            <span class="summary-value">
                                总计: ${user.totalSchedules} | 
                                <span class="text-success">已完成: ${user.completedSchedules}</span> | 
                                <span class="text-warning">待办: ${user.pendingSchedules}</span> | 
                                完成率: ${completionRate}%
                            </span>
                        </div>
                        <div class="progress" style="height: 8px;">
                            <div class="progress-bar bg-success" style="width: ${completionRate}%;"></div>
                            <div class="progress-bar bg-warning" style="width: ${100 - completionRate}%;"></div>
                        </div>
                    </div>
                </div>
            `;
        }).join('');
    }

    renderDailySummary(dailySummary) {
        const tbody = document.getElementById('daily-summary-table');
        
        if (dailySummary.length === 0) {
            tbody.innerHTML = '<tr><td colspan="4" class="text-center text-muted">暂无数据</td></tr>';
            return;
        }

        tbody.innerHTML = dailySummary.map(day => `
            <tr>
                <td><strong>${day.date}</strong></td>
                <td>¥${day.totalAmount.toFixed(2)}</td>
                <td>${day.expenseCount}</td>
                <td>${day.scheduleCount}</td>
            </tr>
        `).join('');
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new FamilyEventBook();
});
