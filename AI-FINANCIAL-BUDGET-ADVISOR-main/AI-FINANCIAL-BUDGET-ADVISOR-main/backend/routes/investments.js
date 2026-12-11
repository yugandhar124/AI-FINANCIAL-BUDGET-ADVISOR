const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getPool } = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// SIP plans data (mock data with real Indian market options)
const sipPlans = [
    {
        name: 'Axis Bluechip Fund',
        category: 'Large Cap Equity',
        returns: '12-15%',
        riskLevel: 'medium',
        minInvestment: 500,
        description: 'Invest in large, well-established companies with stable growth potential.',
        fundHouse: 'Axis Mutual Fund'
    },
    {
        name: 'Mirae Asset Emerging Bluechip',
        category: 'Large & Mid Cap',
        returns: '14-18%',
        riskLevel: 'medium-high',
        minInvestment: 1000,
        description: 'Balanced exposure to large and mid-sized companies with growth potential.',
        fundHouse: 'Mirae Asset'
    },
    {
        name: 'SBI Small Cap Fund',
        category: 'Small Cap Equity',
        returns: '15-20%',
        riskLevel: 'high',
        minInvestment: 500,
        description: 'High growth potential by investing in emerging small companies.',
        fundHouse: 'SBI Mutual Fund'
    },
    {
        name: 'HDFC Balanced Advantage',
        category: 'Hybrid Fund',
        returns: '10-12%',
        riskLevel: 'low-medium',
        minInvestment: 500,
        description: 'Dynamic allocation between equity and debt for balanced returns.',
        fundHouse: 'HDFC Mutual Fund'
    },
    {
        name: 'PPF (Public Provident Fund)',
        category: 'Government Savings',
        returns: '7.1%',
        riskLevel: 'low',
        minInvestment: 500,
        description: 'Tax-free long-term savings with sovereign guarantee.',
        fundHouse: 'Government of India'
    },
    {
        name: 'NPS Tier 1',
        category: 'Retirement Planning',
        returns: '9-12%',
        riskLevel: 'low-medium',
        minInvestment: 1000,
        description: 'National Pension System for retirement corpus building with tax benefits.',
        fundHouse: 'PFRDA'
    }
];

// Insurance plans data
const insurancePlans = [
    {
        name: 'Term Life Insurance - HDFC Click2Protect',
        type: 'Term Insurance',
        coverage: '1 Crore',
        premium: '12,000/year',
        benefits: 'High coverage at low premium, tax benefits under 80C',
        provider: 'HDFC Life'
    },
    {
        name: 'Health Insurance - Star Family Health Optima',
        type: 'Health Insurance',
        coverage: '5 Lakhs',
        premium: '15,000/year',
        benefits: 'Family floater plan, cashless hospitalization, pre-existing disease cover',
        provider: 'Star Health'
    },
    {
        name: 'ULIP - ICICI Pru Signature',
        type: 'Investment + Insurance',
        coverage: 'Variable',
        premium: '50,000/year',
        benefits: 'Market-linked returns with life cover, partial withdrawal facility',
        provider: 'ICICI Prudential'
    },
    {
        name: 'Endowment Plan - LIC New Jeevan Anand',
        type: 'Savings + Insurance',
        coverage: '5 Lakhs',
        premium: '30,000/year',
        benefits: 'Guaranteed returns with bonus, life cover extended even after maturity',
        provider: 'LIC of India'
    }
];

// Get personalized investment suggestions
router.get('/suggestions', authenticate, async (req, res) => {
    try {
        const pool = getPool();
        
        // Get user profile data
        const [userData] = await pool.query(
            'SELECT monthly_income, created_at FROM users WHERE id = ?',
            [req.user.id]
        );

        const monthlyIncome = parseFloat(userData[0]?.monthly_income || 0);
        const accountAge = new Date() - new Date(userData[0]?.created_at || new Date());
        const monthsActive = Math.max(1, Math.floor(accountAge / (1000 * 60 * 60 * 24 * 30)));

        // Get spending patterns
        const [expenseData] = await pool.query(`
            SELECT SUM(amount) as total_expenses 
            FROM expenses 
            WHERE user_id = ? 
            AND expense_date >= DATE_SUB(CURRENT_DATE(), INTERVAL 3 MONTH)
        `, [req.user.id]);

        const totalExpenses = parseFloat(expenseData[0]?.total_expenses || 0);
        const avgMonthlyExpense = totalExpenses / 3;
        const disposableIncome = Math.max(0, monthlyIncome - avgMonthlyExpense);

        // Calculate risk profile
        const savingsRate = monthlyIncome > 0 ? parseFloat(((monthlyIncome - avgMonthlyExpense) / monthlyIncome * 100).toFixed(1)) : 0;
        let riskProfile = 'moderate';
        if (savingsRate > 30) riskProfile = 'aggressive';
        else if (savingsRate > 0 && savingsRate <= 15) riskProfile = 'conservative';

        const recommendedMonthlyInvestment = Math.max(1000, Math.round((monthlyIncome * 0.2) / 500) * 500); // 20% of monthly income, rounded to nearest 500

        const formatINR = (n) => '₹' + Number(n || 0).toLocaleString('en-IN');

        // Top recommendations mapping to what frontend expects
        const topRecommendations = sipPlans.map((sip, idx) => ({
            id: `rec-${idx}`,
            name: sip.name,
            category: sip.category,
            fundHouse: sip.fundHouse || 'Mutual Fund',
            riskLevel: sip.riskLevel,
            mlScore: parseFloat((0.75 + (idx * 0.04) % 0.22).toFixed(2)),
            returns: sip.returns,
            minInvestment: sip.minInvestment || 500,
            recommendedAmount: Math.max(sip.minInvestment || 500, Math.round((recommendedMonthlyInvestment * 0.3) / 100) * 100),
            horizon: sip.riskLevel === 'high' ? '7+ Years' : sip.riskLevel === 'medium' ? '5+ Years' : '3+ Years',
            whyRecommended: `Matches your ${riskProfile} risk profile and helps build a high-yielding long-term portfolio.`,
            taxBenefit: sip.category.toLowerCase().includes('elss') || sip.category.toLowerCase().includes('tax') || sip.name.includes('PPF') || sip.name.includes('NPS'),
            lockIn: sip.name.includes('PPF') ? 15 : sip.name.includes('NPS') ? 10 : sip.category.toLowerCase().includes('elss') ? 3 : 0,
            type: sip.riskLevel === 'low' ? 'fd' : 'sip'
        })).filter(sip => {
            if (riskProfile === 'conservative' && sip.riskLevel === 'low') return true;
            if (riskProfile === 'moderate' && ['low', 'low-medium', 'medium'].includes(sip.riskLevel)) return true;
            if (riskProfile === 'aggressive') return true;
            return false;
        });

        // Tax saving options mapping to what frontend expects
        const taxSavingOptions = [];
        
        // Filter elements from sipPlans for tax saving options
        sipPlans.forEach((sip) => {
            const nameLower = sip.name.toLowerCase();
            const catLower = sip.category.toLowerCase();
            if (catLower.includes('elss') || catLower.includes('tax') || nameLower.includes('ppf') || nameLower.includes('nps')) {
                taxSavingOptions.push({
                    name: sip.name,
                    category: sip.category,
                    description: sip.description,
                    whyRecommended: `Helps save tax under Section 80C while offering attractive historical returns.`,
                    returns: sip.returns,
                    lockIn: nameLower.includes('ppf') ? 15 : nameLower.includes('nps') ? 10 : 3,
                    type: nameLower.includes('ppf') ? 'ppf' : nameLower.includes('nps') ? 'nps' : 'elss',
                    recommendedAmount: Math.max(sip.minInvestment || 500, Math.round((recommendedMonthlyInvestment * 0.25) / 100) * 100)
                });
            }
        });

        // Fallback default tax options if none found
        if (taxSavingOptions.length === 0) {
            taxSavingOptions.push(
                {
                    name: 'PPF (Public Provident Fund)',
                    category: 'Government Savings',
                    description: 'Tax-free long-term savings with sovereign guarantee.',
                    whyRecommended: 'Sovereign backed 100% safe investment option with tax benefits under Sec 80C.',
                    returns: '7.1%',
                    lockIn: 15,
                    type: 'ppf',
                    recommendedAmount: 2000
                },
                {
                    name: 'SBI ELSS Tax Saver Fund',
                    category: 'Equity Linked Savings Scheme',
                    description: 'Invest in diversified equities for high returns with 3-year lock-in.',
                    whyRecommended: 'Lowest lock-in period among all 80C options with potential for high equity returns.',
                    returns: '15.6%',
                    lockIn: 3,
                    type: 'elss',
                    recommendedAmount: 3000
                }
            );
        }

        const reasoning = [
            `Based on your monthly income of ${formatINR(monthlyIncome)}, we recommend saving/investing at least 20% of your earnings.`,
            `Your calculated savings rate is ${savingsRate}%, putting you in the ${riskProfile.toUpperCase()} risk tier.`,
            `We recommend diversifying your investments with ${riskProfile === 'aggressive' ? '60% Equities and 40% Debt/Fixed Income' : riskProfile === 'moderate' ? '40% Equities, 40% Debt, and 20% hybrid options' : '20% Equities and 80% safe Fixed Income/Debt options'}.`
        ];

        const suggestions = {
            riskProfile: riskProfile.charAt(0).toUpperCase() + riskProfile.slice(1),
            savingsRate,
            recommendedMonthlyInvestment,
            reasoning,
            topRecommendations,
            taxSavingOptions
        };

        res.json({ suggestions });
    } catch (error) {
        console.error('Get investment suggestions error:', error);
        res.status(500).json({ error: 'Failed to get investment suggestions' });
    }
});

// Get user's saved investment interests
router.get('/saved', authenticate, async (req, res) => {
    try {
        const pool = getPool();
        const [investments] = await pool.query(
            `SELECT id, type, name, description, expected_returns, risk_level, recommended_amount, created_at
             FROM investment_suggestions 
             WHERE user_id = ? AND is_active = TRUE
             ORDER BY created_at DESC`,
            [req.user.id]
        );

        res.json({ investments });
    } catch (error) {
        console.error('Get saved investments error:', error);
        res.status(500).json({ error: 'Failed to get saved investments' });
    }
});

// Calculate investment returns
router.post('/calculate-returns', authenticate, (req, res) => {
    try {
        const { principal, monthlyContribution, years, expectedReturn } = req.body;
        
        const r = expectedReturn / 100 / 12; // Monthly rate
        const n = years * 12; // Total months
        
        // Future value of lumpsum
        const lumpsumFV = principal * Math.pow(1 + expectedReturn / 100, years);
        
        // Future value of SIP (monthly)
        const sipFV = monthlyContribution * (Math.pow(1 + r, n) - 1) / r * (1 + r);
        
        const totalInvestment = principal + (monthlyContribution * n);
        const totalReturns = lumpsumFV + sipFV - totalInvestment;

        res.json({
            totalInvestment,
            totalReturns: Math.round(totalReturns),
            maturityAmount: Math.round(lumpsumFV + sipFV),
            wealthGained: Math.round(totalReturns)
        });
    } catch (error) {
        console.error('Calculate returns error:', error);
        res.status(500).json({ error: 'Failed to calculate returns' });
    }
});

router.get('/portfolio', authenticate, async (req, res) => {
    try {
        const pool = getPool();
        // Fetch user active investments
        const [investments] = await pool.query(
            'SELECT * FROM investments WHERE user_id = ? AND is_active = TRUE ORDER BY created_at DESC',
            [req.user.id]
        );

        let totalInvested = 0;
        let totalCurrentValue = 0;

        investments.forEach(inv => {
            totalInvested += parseFloat(inv.invested_amount || 0);
            totalCurrentValue += parseFloat(inv.current_value || 0);
        });

        const totalGain = totalCurrentValue - totalInvested;
        const gainPercent = totalInvested > 0 ? parseFloat(((totalGain / totalInvested) * 100).toFixed(2)) : 0;
        const totalInvestments = investments.length;

        res.json({
            investments,
            summary: {
                totalInvested,
                totalCurrentValue,
                totalGain,
                gainPercent,
                totalInvestments
            }
        });
    } catch (error) {
        console.error('Get portfolio error:', error);
        res.status(500).json({ error: 'Failed to get portfolio data' });
    }
});

router.post('/add', authenticate, async (req, res) => {
    try {
        const { type, name, investedAmount, monthlyAmount = 0, notes } = req.body;
        if (!name || !investedAmount) {
            return res.status(400).json({ error: 'Name and invested amount are required' });
        }

        const pool = getPool();
        const id = uuidv4();
        
        let riskLevel = 'medium';
        if (type === 'ppf' || type === 'fd') riskLevel = 'low';
        else if (type === 'crypto') riskLevel = 'high';
        
        const parseAmount = (val) => {
            const parsed = parseFloat(val);
            return isNaN(parsed) ? 0 : parsed;
        };

        await pool.query(
            `INSERT INTO investments (id, user_id, type, name, invested_amount, current_value, monthly_sip_amount, risk_level, notes)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
            [id, req.user.id, type, name, parseAmount(investedAmount), parseAmount(investedAmount), parseAmount(monthlyAmount), riskLevel, notes || null]
        );

        res.status(201).json({ success: true, message: 'Investment added successfully', id });
    } catch (error) {
        console.error('Add investment error:', error);
        res.status(500).json({ error: 'Failed to add investment' });
    }
});

router.post('/calculate-sip', authenticate, (req, res) => {
    try {
        const { monthlyAmount, years, expectedReturn, lumpsum = 0 } = req.body;

        const P = parseFloat(monthlyAmount || 0);
        const y = parseFloat(years || 0);
        const r = parseFloat(expectedReturn || 0);
        const L = parseFloat(lumpsum || 0);

        const i = r / 100 / 12; // Monthly interest rate
        const n = y * 12; // Total number of months

        const lumpsumFV = L * Math.pow(1 + r / 100, y);

        let sipFV = 0;
        if (i > 0) {
            sipFV = P * ((Math.pow(1 + i, n) - 1) / i) * (1 + i);
        } else {
            sipFV = P * n;
        }

        const totalInvested = L + (P * n);
        const maturityAmount = Math.round(lumpsumFV + sipFV);
        const wealthGained = Math.max(0, maturityAmount - totalInvested);

        const realValueAdjusted = Math.round(maturityAmount / Math.pow(1 + 0.06, y));

        const breakdown = [];
        for (let t = 1; t <= y; t++) {
            const months = t * 12;
            const yearLumpsumFV = L * Math.pow(1 + r / 100, t);
            let yearSipFV = 0;
            if (i > 0) {
                yearSipFV = P * ((Math.pow(1 + i, months) - 1) / i) * (1 + i);
            } else {
                yearSipFV = P * months;
            }

            breakdown.push({
                year: t,
                invested: Math.round(L + (P * months)),
                value: Math.round(yearLumpsumFV + yearSipFV)
            });
        }

        res.json({
            totalInvested,
            maturityAmount,
            wealthGained,
            realValueAdjusted,
            breakdown
        });
    } catch (error) {
        console.error('Calculate SIP error:', error);
        res.status(500).json({ error: 'Failed to calculate SIP' });
    }
});

module.exports = router;
