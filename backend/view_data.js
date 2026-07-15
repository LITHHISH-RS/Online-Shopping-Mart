const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '.env') });

// Force fallback URI for this network
const uri = "mongodb://lithhishrs24aid_db_user:R.S.Lithhish2006@ac-l0ojoqj-shard-00-00.hfnid3m.mongodb.net:27017/pickle?ssl=true&authSource=admin";

async function viewData() {
    console.log('🔄 Connecting to MongoDB to fetch your data...');
    try {
        await mongoose.connect(uri);
        console.log('✅ Connected!\n');

        // Define schemas to match your models
        const User = mongoose.model('User', new mongoose.Schema({ username: String, email: String, createdAt: Date }));
        const Order = mongoose.model('Order', new mongoose.Schema({ customerName: String, total: Number, status: String, createdAt: Date }));

        const users = await User.find().sort({ createdAt: -1 });
        const orders = await Order.find().sort({ createdAt: -1 });

        console.log('👥 REGISTERED USERS:');
        if (users.length === 0) console.log('   (No users found)');
        users.forEach((u, i) => {
            console.log(`   ${i+1}. ${u.username} (${u.email}) - Joined: ${u.createdAt.toLocaleDateString()}`);
        });

        console.log('\n📦 RECENT ORDERS:');
        if (orders.length === 0) console.log('   (No orders found)');
        orders.forEach((o, i) => {
            console.log(`   ${i+1}. ${o.customerName} - Total: $${o.total.toFixed(2)} - Status: ${o.status}`);
        });

        process.exit(0);
    } catch (err) {
        console.error('❌ Error viewing data:', err.message);
        process.exit(1);
    }
}

viewData();
