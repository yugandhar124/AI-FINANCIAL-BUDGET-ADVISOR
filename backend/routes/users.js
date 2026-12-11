// ============================================================
// users.js
// ============================================================
const express = require('express');
const bcrypt = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { getPool } = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/profile', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    const [users] = await pool.execute(
      'SELECT id, name, email, phone, monthly_income, currency, risk_profile, occupation, date_of_birth, is_email_verified, created_at FROM users WHERE id = ?',
      [req.user.id]
    );
    if (!users.length) return res.status(404).json({ error: 'User not found' });
    res.json({ user: users[0] });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get profile' });
  }
});

router.put('/profile', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    const { name, phone, monthlyIncome, currency, riskProfile, occupation, dateOfBirth } = req.body;
    await pool.execute(
      `UPDATE users SET name=COALESCE(?,name), phone=COALESCE(?,phone), monthly_income=COALESCE(?,monthly_income),
       currency=COALESCE(?,currency), risk_profile=COALESCE(?,risk_profile), occupation=COALESCE(?,occupation),
       date_of_birth=COALESCE(?,date_of_birth), updated_at=NOW() WHERE id=?`,
      [name, phone, monthlyIncome ? parseFloat(monthlyIncome) : null, currency, riskProfile, occupation, dateOfBirth, req.user.id]
    );
    res.json({ success: true, message: 'Profile updated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update profile' });
  }
});

router.put('/change-password', authenticate, async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) return res.status(400).json({ error: 'Both fields required' });
    const pool = getPool();
    const [users] = await pool.execute('SELECT password FROM users WHERE id=?', [req.user.id]);
    const valid = await bcrypt.compare(currentPassword, users[0].password);
    if (!valid) return res.status(400).json({ error: 'Current password is incorrect' });
    const hash = await bcrypt.hash(newPassword, 12);
    await pool.execute('UPDATE users SET password=?, updated_at=NOW() WHERE id=?', [hash, req.user.id]);
    res.json({ success: true, message: 'Password changed successfully' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to change password' });
  }
});

router.delete('/account', authenticate, async (req, res) => {
  try {
    const { password } = req.body;
    const pool = getPool();
    const [users] = await pool.execute('SELECT password FROM users WHERE id=?', [req.user.id]);
    const valid = await bcrypt.compare(password, users[0].password);
    if (!valid) return res.status(400).json({ error: 'Incorrect password' });
    await pool.execute('UPDATE users SET is_active=FALSE WHERE id=?', [req.user.id]);
    res.json({ success: true, message: 'Account deactivated' });
  } catch (err) {
    res.status(500).json({ error: 'Failed to deactivate account' });
  }
});

router.get('/dashboard', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    
    // 1. Get monthly income
    const [users] = await pool.execute('SELECT monthly_income FROM users WHERE id = ?', [req.user.id]);
    if (!users.length) return res.status(404).json({ error: 'User not found' });
    const monthlyIncome = parseFloat(users[0].monthly_income || 0);

    // 2. Sum expenses for current month
    const [[totals]] = await pool.execute(
      `SELECT COALESCE(SUM(amount), 0) AS total 
       FROM expenses 
       WHERE user_id = ? AND MONTH(expense_date) = MONTH(CURRENT_DATE()) AND YEAR(expense_date) = YEAR(CURRENT_DATE())`,
      [req.user.id]
    );
    const totalExpenses = parseFloat(totals.total || 0);

    // 3. Calculate remaining and savings rate
    const remaining = monthlyIncome - totalExpenses;
    const savingsRate = monthlyIncome > 0 ? (remaining / monthlyIncome) * 100 : 0;

    // 4. Calculate category expenses
    const [categoryExpenses] = await pool.execute(
      `SELECT c.name, COALESCE(SUM(e.amount), 0) AS amount, c.color 
       FROM budget_categories c
       LEFT JOIN expenses e ON e.category_id = c.id AND MONTH(e.expense_date) = MONTH(CURRENT_DATE()) AND YEAR(e.expense_date) = YEAR(CURRENT_DATE())
       WHERE c.user_id = ?
       GROUP BY c.id, c.name, c.color
       ORDER BY amount DESC`,
      [req.user.id]
    );
    categoryExpenses.forEach(c => c.amount = parseFloat(c.amount));

    // 5. Get recent expenses
    const [recentExpenses] = await pool.execute(
      `SELECT e.id, e.description, e.amount, c.name AS category_name, c.color AS category_color, e.expense_date
       FROM expenses e
       LEFT JOIN budget_categories c ON e.category_id = c.id
       WHERE e.user_id = ?
       ORDER BY e.expense_date DESC, e.created_at DESC
       LIMIT 10`,
      [req.user.id]
    );
    recentExpenses.forEach(e => e.amount = parseFloat(e.amount));

    // 6. Heuristic financial health score (0-100)
    let score = 60;
    if (savingsRate > 40) {
      score += 40;
    } else if (savingsRate > 20) {
      score += 30;
    } else if (savingsRate > 0) {
      score += 15;
    } else if (savingsRate < 0) {
      score -= 20;
    }

    if (remaining < 0) {
      score -= 20;
    }

    // Check category overspent conditions
    const [categories] = await pool.execute(
      'SELECT allocated_amount, spent_amount FROM budget_categories WHERE user_id = ?',
      [req.user.id]
    );
    let overspentCount = 0;
    categories.forEach(c => {
      if (parseFloat(c.spent_amount) > parseFloat(c.allocated_amount)) {
        overspentCount++;
      }
    });

    if (overspentCount === 0 && categories.length > 0) {
      score += 15;
    } else {
      score -= overspentCount * 5;
    }

    const financialHealthScore = Math.max(0, Math.min(100, Math.round(score)));

    res.json({
      monthlyIncome,
      totalExpenses,
      remaining,
      savingsRate,
      financialHealthScore,
      categoryExpenses,
      recentExpenses
    });
  } catch (err) {
    console.error('Dashboard error:', err);
    res.status(500).json({ error: 'Failed to get dashboard data' });
  }
});

module.exports = router;
