// budget.js
const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getPool } = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

router.get('/categories', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    const [cats] = await pool.execute(
      'SELECT * FROM budget_categories WHERE user_id = ? ORDER BY name', [req.user.id]);
    res.json({ categories: cats });
  } catch (err) {
    res.status(500).json({ error: 'Failed to get categories' });
  }
});

router.get('/summary', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    // 1. Fetch user's monthly income
    const [userRows] = await pool.execute('SELECT monthly_income FROM users WHERE id = ?', [req.user.id]);
    const income = parseFloat(userRows[0]?.monthly_income || 0);

    // 2. Fetch budget category aggregates
    const [budgetRows] = await pool.execute(
      'SELECT COALESCE(SUM(allocated_amount), 0) as totalBudget, COALESCE(SUM(spent_amount), 0) as totalSpent FROM budget_categories WHERE user_id = ?',
      [req.user.id]
    );

    const totalBudget = parseFloat(budgetRows[0]?.totalBudget || 0);
    const totalSpent = parseFloat(budgetRows[0]?.totalSpent || 0);
    const remaining = totalBudget - totalSpent;
    const savingsRate = income > 0 ? ((income - totalSpent) / income) * 100 : 0;

    res.json({
      totalBudget,
      totalSpent,
      remaining,
      savingsRate
    });
  } catch (err) {
    console.error('Get budget summary error:', err);
    res.status(500).json({ error: 'Failed to get budget summary' });
  }
});

router.get('/recommendations', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    // Fetch user categories
    const [cats] = await pool.execute(
      'SELECT name, allocated_amount, spent_amount FROM budget_categories WHERE user_id = ? ORDER BY name',
      [req.user.id]
    );

    // Fetch monthly income
    const [userRows] = await pool.execute('SELECT monthly_income FROM users WHERE id = ?', [req.user.id]);
    const income = parseFloat(userRows[0]?.monthly_income || 0);

    const recommendations = [];

    // Rule 1: Overspending in categories
    for (const cat of cats) {
      const allocated = parseFloat(cat.allocated_amount || 0);
      const spent = parseFloat(cat.spent_amount || 0);
      if (allocated > 0) {
        const ratio = spent / allocated;
        if (ratio > 1.0) {
          recommendations.push({
            type: 'budgeting',
            message: `You have overspent in your "${cat.name}" category by ₹${(spent - allocated).toLocaleString('en-IN')}. Consider reducing your spending here or allocating more funds from other categories.`,
            suggestedAllocation: spent
          });
        } else if (ratio >= 0.9) {
          recommendations.push({
            type: 'warning',
            message: `Your spending in "${cat.name}" has reached ${(ratio * 100).toFixed(0)}% of your limit. Be cautious with additional purchases in this category.`,
            potentialSavings: allocated - spent
          });
        }
      }
    }

    // Rule 2: Allocation check relative to income (50/30/20 rule)
    if (income > 0) {
      const totalBudget = cats.reduce((acc, curr) => acc + parseFloat(curr.allocated_amount || 0), 0);
      if (totalBudget > income) {
        recommendations.push({
          type: 'alert',
          message: `Your total allocated budget (₹${totalBudget.toLocaleString('en-IN')}) exceeds your monthly income (₹${income.toLocaleString('en-IN')}). Consider scaling back your budget categories to avoid debt.`,
          suggestedAllocation: income
        });
      }

      // Check if saving is less than 20%
      const savingsCategory = cats.find(c => c.name.toLowerCase().includes('save') || c.name.toLowerCase().includes('invest'));
      const savingsAllocated = savingsCategory ? parseFloat(savingsCategory.allocated_amount) : 0;
      if (savingsAllocated < income * 0.20) {
        recommendations.push({
          type: 'savings',
          message: `Your savings and investment allocation is currently below the recommended 20% of your income. Increasing this to ₹${(income * 0.2).toLocaleString('en-IN')} will help secure your long-term goals.`,
          suggestedAllocation: income * 0.2
        });
      }
    }

    // If no specific recommendations, send standard healthy tips
    if (recommendations.length === 0) {
      recommendations.push({
        type: 'info',
        message: 'Your category budgets are well-balanced and you are spending within your limits. Great job maintaining financial discipline!',
        potentialSavings: income * 0.1
      });
      recommendations.push({
        type: 'tip',
        message: 'Try setting up an automated transfer to your savings or investment account on salary day to build wealth consistently.',
        suggestedAllocation: income > 0 ? income * 0.1 : 5000
      });
    }

    res.json({ recommendations });
  } catch (err) {
    console.error('Get budget recommendations error:', err);
    res.status(500).json({ error: 'Failed to get budget recommendations' });
  }
});

router.post('/categories', authenticate, async (req, res) => {
  try {
    const { name, allocatedAmount = 0, color = '#3b82f6', icon = 'wallet' } = req.body;
    if (!name) return res.status(400).json({ error: 'Name is required' });
    const pool = getPool();
    const id = uuidv4();
    await pool.execute(
      'INSERT INTO budget_categories (id, user_id, name, allocated_amount, color, icon) VALUES (?, ?, ?, ?, ?, ?)',
      [id, req.user.id, name, parseFloat(allocatedAmount), color, icon]);
    res.status(201).json({ success: true, id });
  } catch (err) {
    res.status(500).json({ error: 'Failed to create category' });
  }
});

router.put('/categories/:id', authenticate, async (req, res) => {
  try {
    const { name, allocatedAmount, color, icon } = req.body;
    const pool = getPool();
    await pool.execute(
      `UPDATE budget_categories SET name=COALESCE(?,name), allocated_amount=COALESCE(?,allocated_amount),
       color=COALESCE(?,color), icon=COALESCE(?,icon) WHERE id=? AND user_id=?`,
      [name, allocatedAmount ? parseFloat(allocatedAmount) : null, color, icon, req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to update category' });
  }
});

router.delete('/categories/:id', authenticate, async (req, res) => {
  try {
    const pool = getPool();
    await pool.execute('DELETE FROM budget_categories WHERE id=? AND user_id=?', [req.params.id, req.user.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: 'Failed to delete category' });
  }
});

module.exports = router;
