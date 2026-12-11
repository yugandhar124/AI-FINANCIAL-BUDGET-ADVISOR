const express = require('express');
const { v4: uuidv4 } = require('uuid');
const { getPool } = require('../database/connection');
const { authenticate } = require('../middleware/auth');

const router = express.Router();

// Enhanced financial knowledge base with specific advice and conversational responses
const financialKnowledge = {
    budgeting: {
        keywords: ['budget', 'spending', 'expense', 'expenses', 'monthly spend', 'overspending', 'where is my money', 'tracking', 'track'],
        tips: [
            "Track every expense for 30 days to identify spending leaks",
            "Use the 50/30/20 rule: 50% needs, 30% wants, 20% savings",
            "Set up spending alerts when you exceed category budgets",
            "Review subscriptions monthly - cancel unused services"
        ],
        question: "Would you like me to analyze your current spending patterns?"
    },
    savings: {
        keywords: ['save', 'saving', 'emergency fund', 'savings goal', 'how much to save', 'savings account'],
        tips: [
            "Start with saving 10% of income, gradually increase to 20%",
            "Keep emergency fund in a high-yield savings account",
            "Automate savings on salary day - pay yourself first",
            "Use the 'save the change' rule for small purchases"
        ],
        question: "What's your current monthly savings target?"
    },
    investment: {
        keywords: ['invest', 'sip', 'mutual fund', 'stock', 'returns', 'portfolio', 'where to invest', 'fd', 'ppf', 'nps', 'elss', 'shares', 'equity'],
        tips: [
            "Start SIPs early - even ₹500/month compounds significantly over time",
            "Diversify: 60% equity, 30% debt, 10% gold/other for balanced risk",
            "Index funds are great for beginners - low fees, market returns",
            "Review and rebalance your portfolio every 6 months"
        ],
        question: "Are you looking for short-term (1-3 years) or long-term (5+ years) investments?"
    },
    debt: {
        keywords: ['debt', 'loan', 'emi', 'credit card', 'interest', 'repay', 'personal loan', 'home loan', 'car loan'],
        tips: [
            "Pay off highest interest debt first (avalanche method)",
            "Never miss EMI payments - affects CIBIL score for years",
            "Consider balance transfer if credit card interest is high",
            "Avoid taking new loans until existing high-interest debt is cleared"
        ],
        question: "What's your total monthly EMI burden right now?"
    },
    insurance: {
        keywords: ['insurance', 'life cover', 'health insurance', 'term plan', 'mediclaim', 'lic', 'policy', 'coverage'],
        tips: [
            "Term insurance should be 10-15x your annual income",
            "Health insurance: minimum ₹5-10 lakhs family floater",
            "Buy insurance when young - premiums increase with age",
            "Review coverage annually - increase with salary hikes"
        ],
        question: "Do you currently have life and health insurance?"
    },
    tax: {
        keywords: ['tax', '80c', '80d', 'deduction', 'income tax', 'tax saving', 'itr', 'tax return', 'taxable'],
        tips: [
            "Maximize Section 80C: ₹1.5L via PPF, ELSS, LIC, NPS, home loan principal",
            "Additional ₹50K deduction via NPS under 80CCD(1B)",
            "Health insurance premium deductible under 80D",
            "Home loan interest deductible up to ₹2L under Section 24"
        ],
        question: "What's your approximate annual taxable income?"
    },
    goals: {
        keywords: ['goal', 'financial goal', 'buy house', 'car', 'education', 'retirement', 'planning', 'future', 'dream', 'target'],
        tips: [
            "Define SMART goals: Specific, Measurable, Achievable, Relevant, Time-bound",
            "Separate short-term (1-3 yrs), medium-term (3-7 yrs), long-term (7+ yrs) goals",
            "Calculate monthly SIP needed for each goal using goal calculators",
            "Prioritize goals: emergency fund > high-interest debt > retirement > other goals"
        ],
        question: "What's your most important financial goal right now?"
    },
    crypto: {
        keywords: ['crypto', 'bitcoin', 'ethereum', 'cryptocurrency', 'blockchain', 'digital currency'],
        tips: [
            "Crypto is highly volatile - only invest what you can afford to lose",
            "Consider crypto as 5-10% of your portfolio maximum",
            "Use reputable exchanges and secure wallets",
            "Understand the technology before investing significantly"
        ],
        question: "Are you interested in crypto for investment or learning purposes?"
    },
    gold: {
        keywords: ['gold', 'sovereign gold bond', 'sgb', 'digital gold', 'jewelry'],
        tips: [
            "Sovereign Gold Bonds (SGBs) are better than physical gold - no storage issues",
            "Gold ETFs offer liquidity and no making charges",
            "Allocate 10-15% of portfolio to gold for stability",
            "SGBs provide 2.5% annual interest plus gold appreciation"
        ],
        question: "Are you looking at gold for investment or personal use?"
    }
};

// General conversation patterns for normal chatting
const conversationPatterns = {
    greetings: {
        patterns: [/^(hi|hello|hey|namaste|good morning|good afternoon|good evening)/i],
        responses: [
            "Hello! How are you doing today?",
            "Hi there! How can I brighten your day?",
            "Hey! Great to see you! What's on your mind?",
            "Namaste! How has your day been so far?"
        ]
    },
    wellbeing: {
        patterns: [/how are you|how do you do|what's up|how are things/i],
        responses: [
            "I'm doing wonderfully, thank you for asking! I'm here to help you with anything you need. How about you?",
            "I'm feeling great and ready to assist! What can I help you with today?",
            "I'm doing well! Always happy to help with your financial questions or just chat. How are you feeling?"
        ]
    },
    personal: {
        patterns: [/what about you|tell me about yourself|who are you/i],
        responses: [
            "I'm your AI Financial Assistant! I love helping people manage their money better and achieve their financial goals. When I'm not helping with finances, I enjoy learning new things and having great conversations like this one!",
            "I'm a friendly AI assistant passionate about financial wellness! I find great joy in helping people understand money matters and make better financial decisions. What would you like to know about me?"
        ]
    },
    feelings: {
        patterns: [/(i'm|i am) (happy|sad|excited|worried|stressed|good|great|okay|fine)/i],
        responses: [
            "That's wonderful to hear! Your feelings are valid and important. Is there anything I can do to make your day even better?",
            "I appreciate you sharing that with me! Remember, I'm here to support you whether you need financial advice or just someone to talk to.",
            "Thank you for being open with me! Your emotional well-being is just as important as your financial health. How can I help you today?"
        ]
    },
    weekend: {
        patterns: [/weekend|holiday|vacation|break/i],
        responses: [
            "Weekends are perfect for both relaxation and planning! Have you thought about doing a quick financial review? It only takes 10 minutes and can set you up for success!",
            "I hope you have a wonderful weekend! It's also a great time to reflect on your financial goals. Would you like some tips on weekend financial planning?"
        ]
    },
    weather: {
        patterns: [/weather|rain|sunny|cold|hot/i],
        responses: [
            "The weather can definitely affect our mood and spending habits! On sunny days, we might be more likely to go out and spend. On rainy days, it's perfect for staying in and reviewing our budget!",
            "Interesting how weather impacts our daily lives, including our finances! Have you noticed how your spending patterns change with different seasons?"
        ]
    },
    food: {
        patterns: [/food|eat|cooking|recipe|restaurant|dinner|lunch|breakfast/i],
        responses: [
            "Food is such an important part of our lives and budget! Have you tracked your food expenses this month? You might be surprised at how much we spend on dining out versus home cooking.",
            "I love talking about food! It's one of the biggest categories in most budgets. Would you like some tips on reducing food expenses without sacrificing quality?"
        ]
    },
    entertainment: {
        patterns: [/movie|music|book|game|netflix|prime|spotify/i],
        responses: [
            "Entertainment is essential for a balanced life! These subscriptions can add up though. Have you reviewed your entertainment subscriptions recently? There might be some savings opportunities!",
            "Great choice for relaxation! Entertainment subscriptions are a common area where we can find savings. Are you getting value from all your current subscriptions?"
        ]
    }
};

// Greeting patterns for better time-based responses
const greetingPatterns = {
    morning: [/\bgood morning\b/, /\bmorning\b/, /\bearly\b/],
    afternoon: [/\bgood afternoon\b/, /\bafternoon\b/],
    evening: [/\bgood evening\b/, /\bevening\b/],
    night: [/\bgood night\b/, /\bnight\b/, /\blate\b/],
    general: [/\bhi\b/, /\bhello\b/, /\bhey\b/, /\bnamaste\b/, /\bhowdy\b/, /\bgreetings\b/, /\bwelcome\b/]
};

// Polite conversation patterns
const politePatterns = {
    thanks: [/\bthank/, /\bthanks\b/, /\bgrateful\b/, /\bappreciate\b/],
    sorry: [/\bsorry\b/, /\bapologize\b/, /\bmy bad\b/],
    bye: [/\bbye\b/, /\bgoodbye\b/, /\bsee you\b/, /\btake care\b/, /\bfarewell\b/],
    compliment: [/\bgood job\b/, /\bwell done\b/, /\bexcellent\b/, /\bgreat\b/, /\bawesome\b/, /\bperfect\b/]
};

// Get chat history
router.get('/history', authenticate, async (req, res) => {
    try {
        const pool = getPool();
        const [messages] = await pool.query(
            `SELECT role, message, timestamp 
             FROM chat_history 
             WHERE user_id = ? 
             ORDER BY timestamp ASC 
             LIMIT 50`,
            [req.user.id]
        );

        res.json({ messages });
    } catch (error) {
        console.error('Get chat history error:', error);
        res.status(500).json({ error: 'Failed to get chat history' });
    }
});

// Send message to AI assistant
router.post('/message', authenticate, async (req, res) => {
    try {
        const { message } = req.body;
        const pool = getPool();
        const userId = req.user.id;

        // Save user message
        await pool.query(
            'INSERT INTO chat_history (id, user_id, role, message) VALUES (?, ?, ?, ?)',
            [uuidv4(), userId, 'user', message]
        );

        // Get comprehensive user financial data
        const userData = await getUserFinancialData(pool, userId);

        // Generate contextual AI response
        const aiResponse = generateSmartResponse(message, userData);

        // Save AI response
        await pool.query(
            'INSERT INTO chat_history (id, user_id, role, message) VALUES (?, ?, ?, ?)',
            [uuidv4(), userId, 'assistant', aiResponse]
        );

        res.json({ response: aiResponse });
    } catch (error) {
        console.error('Chat message error:', error);
        res.status(500).json({ error: 'Failed to process message' });
    }
});

// POST /api/chat/analyze - financial health analysis
router.post('/analyze', authenticate, async (req, res) => {
    try {
        const pool = getPool();
        const userId = req.user.id;
        
        // Save user request message
        await pool.query(
            'INSERT INTO chat_history (id, user_id, role, message) VALUES (?, ?, ?, ?)',
            [uuidv4(), userId, 'user', '📊 Generate my financial health analysis']
        );

        const userData = await getUserFinancialData(pool, userId);
        
        const monthlyIncome = parseFloat(userData.user?.monthly_income || 0);
        const totalExpenses = parseFloat(userData.totalExpenses || 0);
        const expenseRatio = monthlyIncome > 0 ? (totalExpenses / monthlyIncome) * 100 : 0;
        
        let response = `📊 **Your Financial Health Analysis:**\n\n`;
        response += `• **Monthly Income:** ₹${monthlyIncome.toLocaleString('en-IN')}\n`;
        response += `• **This Month's Expenses:** ₹${totalExpenses.toLocaleString('en-IN')}\n`;
        response += `• **Expense Ratio:** ${expenseRatio.toFixed(1)}%\n\n`;
        
        if (monthlyIncome === 0) {
            response += `⚠️ **Income Not Set:** Please update your monthly income in your profile so I can provide deeper budget analysis.\n\n`;
        } else {
            const savings = monthlyIncome - totalExpenses;
            response += `• **Savings Potential:** ₹${savings.toLocaleString('en-IN')}\n\n`;
            
            if (expenseRatio > 90) {
                response += `🔴 **Critical Alert:** You are spending over 90% of your income. It is highly recommended to review non-essential expenses immediately.\n\n`;
            } else if (expenseRatio > 70) {
                response += `🟡 **Warning:** Your spending is relatively high (${expenseRatio.toFixed(1)}%). Consider tracking discretionary expenses to boost savings.\n\n`;
            } else if (expenseRatio < 50) {
                response += `🟢 **Healthy Budget:** Excellent work! You are keeping your expenses under 50% of your income. This leaves ample room for investments.\n\n`;
            } else {
                response += `🔵 **Balanced Budget:** You are maintaining a stable expense ratio. Try to maintain this balance while aiming for a 20% savings target.\n\n`;
            }
        }
        
        if (userData.expenses.length > 0) {
            response += `📂 **Top Spending Categories:**\n`;
            userData.expenses.slice(0, 3).forEach(cat => {
                response += `• ${cat.category}: ₹${parseFloat(cat.total).toLocaleString('en-IN')}\n`;
            });
            response += `\n`;
        }
        
        if (userData.goals.length > 0) {
            response += `🎯 **Savings Goals Progress:**\n`;
            userData.goals.forEach(goal => {
                const progress = (parseFloat(goal.current_amount) / parseFloat(goal.target_amount) * 100).toFixed(1);
                response += `• ${goal.name}: ₹${parseFloat(goal.current_amount).toLocaleString('en-IN')} of ₹${parseFloat(goal.target_amount).toLocaleString('en-IN')} (${progress}%)\n`;
            });
        } else {
            response += `💡 **Tip:** Set up a savings goal to keep track of your financial targets!\n`;
        }

        // Save analysis to chat history so it displays in chat
        await pool.query(
            'INSERT INTO chat_history (id, user_id, role, message, message_type) VALUES (?, ?, ?, ?, ?)',
            [uuidv4(), userId, 'assistant', response, 'analysis']
        );
        
        res.json({ response, messageType: 'analysis' });
    } catch (error) {
        console.error('Analyze error:', error);
        res.status(500).json({ error: 'Failed to analyze financial data' });
    }
});

// Clear chat history
router.delete('/history', authenticate, async (req, res) => {
    try {
        const pool = getPool();
        await pool.query(
            'DELETE FROM chat_history WHERE user_id = ?',
            [req.user.id]
        );

        res.json({ message: 'Chat history cleared' });
    } catch (error) {
        console.error('Clear chat error:', error);
        res.status(500).json({ error: 'Failed to clear chat history' });
    }
});

async function getUserFinancialData(pool, userId) {
    // Get user profile
    const [userRows] = await pool.query(
        'SELECT monthly_income, name, email FROM users WHERE id = ?',
        [userId]
    );
    
    // Get current month expenses by category
    const [expenseRows] = await pool.query(`
        SELECT c.name as category, SUM(e.amount) as total
        FROM expenses e 
        JOIN budget_categories c ON e.category_id = c.id 
        WHERE e.user_id = ? 
        AND MONTH(e.expense_date) = MONTH(CURRENT_DATE())
        AND YEAR(expense_date) = YEAR(CURRENT_DATE())
        GROUP BY c.id 
        ORDER BY total DESC
    `, [userId]);
    
    // Get total expenses this month
    const [totalExpenseRows] = await pool.query(`
        SELECT SUM(amount) as total FROM expenses 
        WHERE user_id = ? 
        AND MONTH(expense_date) = MONTH(CURRENT_DATE())
        AND YEAR(expense_date) = YEAR(CURRENT_DATE())
    `, [userId]);
    
    // Get savings goals
    const [goalsRows] = await pool.query(
        'SELECT name, target_amount, current_amount FROM savings_goals WHERE user_id = ?',
        [userId]
    );
    
    // Get recent large expenses
    const [largeExpenses] = await pool.query(`
        SELECT e.amount, e.description, c.name as category
        FROM expenses e
        JOIN budget_categories c ON e.category_id = c.id
        WHERE e.user_id = ? AND e.amount > 5000
        ORDER BY e.expense_date DESC
        LIMIT 5
    `, [userId]);

    return {
        user: userRows[0] || { monthly_income: 0, name: '' },
        expenses: expenseRows,
        totalExpenses: totalExpenseRows[0]?.total || 0,
        goals: goalsRows,
        largeExpenses: largeExpenses
    };
}

function generateSmartResponse(message, userData) {
    const lowerMessage = message.toLowerCase();
    const monthlyIncome = userData.user?.monthly_income || 0;
    const totalExpenses = userData.totalExpenses || 0;
    const expenseRatio = monthlyIncome > 0 ? (totalExpenses / monthlyIncome) * 100 : 0;
    
    // Check for polite patterns first
    for (const [type, patterns] of Object.entries(politePatterns)) {
        if (patterns.some(p => p.test(lowerMessage))) {
            return generatePoliteResponse(type, userData);
        }
    }
    
    // Check for general conversation patterns (normal chatting)
    for (const [category, data] of Object.entries(conversationPatterns)) {
        if (data.patterns.some(pattern => pattern.test(message))) {
            return generateConversationResponse(category, userData);
        }
    }
    
    // Check for greeting patterns
    for (const [timeOfDay, patterns] of Object.entries(greetingPatterns)) {
        if (patterns.some(p => p.test(lowerMessage))) {
            return generateGreeting(timeOfDay, userData);
        }
    }
    
    // Handle help request
    if (lowerMessage.includes('help') || lowerMessage.includes('what can you do') || lowerMessage.includes('what do you do')) {
        return generateHelpResponse(userData);
    }
    
    // Detect financial topic from message
    let detectedTopic = null;
    for (const [topic, data] of Object.entries(financialKnowledge)) {
        if (data.keywords.some(kw => lowerMessage.includes(kw))) {
            detectedTopic = { topic, ...data };
            break;
        }
    }
    
    // Generate topic-specific response
    if (detectedTopic) {
        return generateTopicResponse(detectedTopic, userData, expenseRatio, monthlyIncome);
    }
    
    // Default contextual response with AI fallback
    return generateDefaultResponse(userData, monthlyIncome, totalExpenses, expenseRatio, message);
}

function generateConversationResponse(category, userData) {
    const name = userData.user?.name ? ` ${userData.user.name.split(' ')[0]}` : '';
    const responses = conversationPatterns[category].responses;
    const randomResponse = responses[Math.floor(Math.random() * responses.length)];
    
    // Add personalization and financial context where appropriate
    let response = randomResponse.replace(/\{name\}/g, name);
    
    // Add contextual financial tips based on conversation category
    switch (category) {
        case 'weekend':
            response += `\\n\\n💡 **Weekend Tip**: Weekends are great for a 15-minute financial review. Check your expenses, plan meals for the week, and set a small savings goal!`;
            break;
        case 'food':
            response += `\\n\\n💰 **Food Budget Tip**: The average person spends 30-40% of their budget on food. Cooking at home can save you ₹2000-5000 per month!`;
            break;
        case 'entertainment':
            response += `\\n\\n📊 **Entertainment Budget**: Consider the 50/30/20 rule - 30% of income for wants, including entertainment. Review subscriptions monthly!`;
            break;
        case 'wellbeing':
            response += `\\n\\n🧘 **Financial Wellness**: Your financial health affects your mental well-being. A small emergency fund can reduce stress significantly!`;
            break;
    }
    
    return response;
}

function generatePoliteResponse(type, userData) {
    const name = userData.user?.name ? ` ${userData.user.name.split(' ')[0]}` : '';
    
    switch (type) {
        case 'thanks':
            return `You're very welcome${name}! 😊 I'm delighted I could help. Remember, I'm always here whenever you need financial guidance. Feel free to ask about budgeting, investments, taxes, or any money matters. Have a wonderful day!`;
        case 'sorry':
            return `No worries at all${name}! 😊 Don't apologize - every question is a step toward better financial understanding. I'm here to help you learn and grow your wealth. What would you like to know?`;
        case 'bye':
            return `Goodbye${name}! 👋 It was a pleasure chatting with you. Remember to track your expenses and stay on top of your financial goals. Come back anytime you need advice. Take care and have a prosperous day! 🌟`;
        case 'compliment':
            return `Thank you so much${name}! 😊 That means a lot. I'm here to make your financial journey smoother and help you achieve your goals. Let's keep working together toward your financial success! What else can I assist you with?`;
        default:
            return `Thank you${name}! 😊 I'm always happy to help with your financial questions. What else would you like to discuss?`;
    }
}

function generateGreeting(timeOfDay, userData) {
    const name = userData.user?.name ? ` ${userData.user.name.split(' ')[0]}` : '';
    const hour = new Date().getHours();
    let greeting = 'Hello';
    let wish = '';
    
    // Determine time-based greeting
    if (timeOfDay === 'morning' || (hour >= 5 && hour < 12)) {
        greeting = 'Good morning';
        wish = 'I hope you have a productive and prosperous day ahead! 🌅';
    } else if (timeOfDay === 'afternoon' || (hour >= 12 && hour < 17)) {
        greeting = 'Good afternoon';
        wish = 'Hope your day is going wonderfully! ☀️';
    } else if (timeOfDay === 'evening' || (hour >= 17 && hour < 21)) {
        greeting = 'Good evening';
        wish = 'I hope you had a great day! 🌆';
    } else if (timeOfDay === 'night' || hour >= 21) {
        greeting = 'Good night';
        wish = 'Rest well and dream of financial success! 🌙';
    } else {
        greeting = 'Hello';
        wish = 'Welcome back! 👋';
    }
    
    let response = `${greeting}${name}! ${wish}\n\n`;
    response += `I'm your AI Financial Advisor, here to help you with:\n\n`;
    response += `💰 **Budgeting** - Track and optimize your spending\n`;
    response += `📊 **Investments** - SIPs, mutual funds, stocks, gold\n`;
    response += `🎯 **Goals** - Plan for home, education, retirement\n`;
    response += `🛡️ **Insurance** - Life and health coverage guidance\n`;
    response += `💳 **Debt** - Manage loans and credit cards\n`;
    response += `📈 **Tax Planning** - Save taxes legally under 80C, 80D\n`;
    response += `₿ **Crypto & Gold** - Alternative investments\n\n`;
    
    // Add personalized suggestion if data exists
    const monthlyIncome = userData.user?.monthly_income || 0;
    if (monthlyIncome > 0) {
        response += `I see your monthly income is ₹${monthlyIncome.toLocaleString('en-IN')}. `;
        if (userData.totalExpenses === 0) {
            response += `Start by adding your expenses so I can provide personalized insights!\n\n`;
        } else {
            const savingsPotential = monthlyIncome - userData.totalExpenses;
            response += `You're currently saving ₹${savingsPotential.toLocaleString('en-IN')} per month. Great start!\n\n`;
        }
    } else {
        response += `� **Tip:** Add your monthly income in your profile for personalized financial advice!\n\n`;
    }
    
    response += `What would you like to discuss today?`;
    return response;
}

function generateHelpResponse(userData) {
    const name = userData.user?.name ? ` ${userData.user.name.split(' ')[0]}` : '';
    const hasIncome = (userData.user?.monthly_income || 0) > 0;
    const hasExpenses = userData.totalExpenses > 0;
    
    let response = `I'm here to help you with all your financial questions${name}! 🤝\n\n`;
    
    response += `**Here are some things you can ask me:**\n\n`;
    response += `💰 **"How much should I save?"**\n`;
    response += `   → Get personalized savings recommendations based on your income\n\n`;
    response += `📊 **"Where should I invest?"**\n`;
    response += `   → Learn about SIPs, mutual funds, stocks, FDs, PPF, NPS, and crypto\n\n`;
    response += `🎯 **"How do I plan for retirement/home/car?"**\n`;
    response += `   → Set SMART financial goals with actionable steps\n\n`;
    response += `📈 **"How can I save tax?"**\n`;
    response += `   → Discover tax-saving options under Section 80C, 80D, 80CCD\n\n`;
    response += `🛡️ **"Do I need insurance?"**\n`;
    response += `   → Understand life and health insurance requirements\n\n`;
    response += `💳 **"How to manage my debt?"**\n`;
    response += `   → Learn strategies to pay off loans and credit cards efficiently\n\n`;
    response += `₿ **"Is crypto/gold a good investment?"**\n`;
    response += `   → Explore alternative investment options\n\n`;
    
    if (!hasIncome) {
        response += `⚠️ **To get personalized advice, please:**\n`;
        response += `   • Add your monthly income in your profile\n`;
    }
    if (!hasExpenses) {
        response += `   • Add some expenses so I can analyze your spending\n`;
    }
    if (!hasIncome || !hasExpenses) {
        response += `\n`;
    }
    
    response += `Feel free to ask me anything in natural language - I'm designed to understand your questions! What would you like to know? 😊`;
    return response;
}

function generateTopicResponse(topic, userData, expenseRatio, monthlyIncome) {
    let response = '';
    
    switch (topic.topic) {
        case 'budgeting':
            if (userData.expenses.length > 0) {
                const topCategory = userData.expenses[0];
                response += `Based on your spending this month, **${topCategory.category}** is your highest expense at **₹${topCategory.total.toLocaleString('en-IN')}**.\n\n`;
                
                if (expenseRatio > 90) {
                    response += `⚠️ **Alert:** You've spent ${expenseRatio.toFixed(1)}% of your income this month. Consider reviewing non-essential expenses.\n\n`;
                } else if (expenseRatio < 50) {
                    response += `✅ **Great job!** You're spending only ${expenseRatio.toFixed(1)}% of your income. This gives you room to save or invest more.\n\n`;
                }
            }
            break;
            
        case 'savings':
            if (monthlyIncome > 0) {
                const recommendedSavings = monthlyIncome * 0.2;
                const currentSavings = monthlyIncome - userData.totalExpenses;
                
                response += `With a monthly income of **₹${monthlyIncome.toLocaleString('en-IN')}**, aim to save at least **₹${recommendedSavings.toLocaleString('en-IN')}** (20%).\n\n`;
                
                if (currentSavings < recommendedSavings * 0.5) {
                    response += `⚠️ Your current spending leaves only ₹${currentSavings.toLocaleString('en-IN')}. Consider cutting discretionary expenses.\n\n`;
                } else if (currentSavings >= recommendedSavings) {
                    response += `✅ You're on track! You have ₹${currentSavings.toLocaleString('en-IN')} available for savings.\n\n`;
                }
            }
            break;
            
        case 'investment':
            if (monthlyIncome > 0) {
                const investableAmount = monthlyIncome * 0.15;
                response += `Based on your income, you could start SIPs of **₹${investableAmount.toLocaleString('en-IN')}** per month.\n\n`;
                
                if (userData.goals.length > 0) {
                    response += `📌 **Your Goals:**\n`;
                    userData.goals.forEach(goal => {
                        const progress = (goal.current_amount / goal.target_amount * 100).toFixed(1);
                        response += `• ${goal.name}: ₹${goal.current_amount.toLocaleString('en-IN')} / ₹${goal.target_amount.toLocaleString('en-IN')} (${progress}%)\n`;
                    });
                    response += `\n`;
                }
            }
            break;
            
        case 'debt':
            if (userData.largeExpenses.length > 0) {
                response += `📊 **Your Recent Large Expenses:**\n`;
                userData.largeExpenses.forEach(exp => {
                    response += `• ${exp.description || exp.category}: ₹${exp.amount.toLocaleString('en-IN')}\n`;
                });
                response += `\nIf these were EMI payments, ensure they don't exceed 40% of your income.\n\n`;
            }
            break;
            
        case 'insurance':
            if (monthlyIncome > 0) {
                const suggestedCover = monthlyIncome * 12 * 10;
                response += `With your income, you should have:\n`;
                response += `🛡️ **Life Insurance:** ₹${(suggestedCover / 100000).toFixed(1)} lakhs term cover\n`;
                response += `🏥 **Health Insurance:** ₹10 lakhs family floater minimum\n\n`;
            }
            break;
            
        case 'tax':
            if (monthlyIncome > 0) {
                const annualIncome = monthlyIncome * 12;
                response += `With annual income ~₹${annualIncome.toLocaleString('en-IN')}, here are tax saving options:\n\n`;
                response += `• **Section 80C:** Up to ₹1.5L via PPF, ELSS, LIC, NPS\n`;
                response += `• **Section 80CCD(1B):** Additional ₹50K in NPS\n`;
                response += `• **Section 80D:** Health insurance premiums\n`;
                response += `• **HRA:** Claim rent exemption if applicable\n\n`;
                
                if (annualIncome > 500000) {
                    response += `💡 You could save approximately ₹46,800 in taxes by fully utilizing 80C deductions.\n\n`;
                }
            }
            break;
    }
    
    // Add relevant tips
    const randomTips = topic.tips.sort(() => 0.5 - Math.random()).slice(0, 2);
    response += `**💡 Tips:**\n`;
    randomTips.forEach((tip, i) => response += `${i + 1}. ${tip}\n`);
    
    // Add follow-up question
    response += `\n**${topic.question}**`;
    
    return response;
}

function generateDefaultResponse(userData, monthlyIncome, totalExpenses, expenseRatio, message) {
    const name = userData.user?.name ? ` ${userData.user.name.split(' ')[0]}` : '';
    let response = `I'm here to help with your financial journey${name}! 🤝\n\n`;
    
    // Check for missing data
    const issues = [];
    if (monthlyIncome === 0) {
        issues.push("You haven't set your monthly income yet");
    }
    if (totalExpenses === 0) {
        issues.push("No expenses recorded this month");
    }
    if (userData.goals.length === 0) {
        issues.push("No savings goals created");
    }
    
    if (issues.length > 0) {
        response += `⚠️ **Setup needed:**\n`;
        issues.forEach(issue => response += `• ${issue}\n`);
        response += `\nComplete your profile for personalized advice.\n\n`;
    } else {
        // Provide comprehensive financial snapshot
        response += `📊 **Your Financial Snapshot:**\n`;
        response += `• Monthly Income: ₹${monthlyIncome.toLocaleString('en-IN')}\n`;
        response += `• This Month's Expenses: ₹${totalExpenses.toLocaleString('en-IN')}\n`;
        response += `• Savings Potential: ₹${(monthlyIncome - totalExpenses).toLocaleString('en-IN')}\n`;
        response += `• Expense Ratio: ${expenseRatio.toFixed(1)}%\n\n`;
        
        if (expenseRatio > 90) {
            response += `⚠️ You're spending over 90% of your income. Consider creating a stricter budget.\n\n`;
        } else if (expenseRatio < 60) {
            response += `✅ Great savings rate! Consider investing the surplus.\n\n`;
        } else {
            response += `💡 You're maintaining a balanced expense ratio. Keep it up!\n\n`;
        }
    }
    
    // Add contextual suggestions based on message analysis
    const lowerMessage = message.toLowerCase();
    if (lowerMessage.includes('confused') || lowerMessage.includes('don\'t know')) {
        response += `No worries! Financial planning can seem overwhelming. Start with small steps:\n\n`;
        response += `1. Track your expenses for 2 weeks\n`;
        response += `2. Set one small savings goal\n`;
        response += `3. Ask me specific questions as they come up\n\n`;
        response += `I'm here to guide you step by step! 🌟`;
    } else if (lowerMessage.includes('lost') || lowerMessage.includes('money')) {
        response += `I understand financial concerns can be stressful. Let's help you find solutions:\n\n`;
        response += `• Review your recent expenses to identify areas to cut back\n`;
        response += `• Consider temporary income sources if needed\n`;
        response += `• Focus on essential expenses first\n\n`;
        response += `Would you like me to analyze your spending patterns?`;
    } else {
        response += `**Ask me specific questions like:**\n`;
        response += `• "How much should I invest in SIPs?"\n`;
        response += `• "What's the best tax saving option for me?"\n`;
        response += `• "Am I spending too much on food/rent?"\n`;
        response += `• "How to plan for retirement?"\n`;
        response += `• "Should I invest in crypto or gold?"\n\n`;
        response += `I'm designed to understand natural language - just ask me anything! 😊`;
    }
    
    return response;
}

module.exports = router;
