require("dotenv").config({path: ".env.local"})

const { Pool } = require("pg");
const pool = new Pool({
    connectionString: process.env.DATABASE_URL,
    ssl: {
        rejectUnauthorized: true
    }
})

async function getAllData(){
    const result = await pool.query('SELECT * FROM street_cleaning');
    return result.rows;
}

module.exports = { pool, getAllData };

