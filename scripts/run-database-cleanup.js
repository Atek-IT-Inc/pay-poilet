#!/usr/bin/env node

/**
 * Database Cleanup Script
 * 
 * This script performs a complete database cleanup by deleting all operational data
 * while preserving user accounts, authentication data, and system configuration settings.
 * 
 * WARNING: This action is IRREVERSIBLE. Use with caution.
 */

import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import readline from 'readline';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
import dotenv from 'dotenv';
dotenv.config({ path: path.join(__dirname, '..', '.env') });

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('❌ Missing required environment variables:');
  console.error('   - VITE_SUPABASE_URL');
  console.error('   - SUPABASE_SERVICE_ROLE_KEY');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

// Create readline interface for user confirmation
const rl = readline.createInterface({
  input: process.stdin,
  output: process.stdout
});

function askQuestion(question) {
  return new Promise((resolve) => {
    rl.question(question, (answer) => {
      resolve(answer);
    });
  });
}

async function confirmCleanup() {
  console.log('\n🚨 DATABASE CLEANUP WARNING 🚨');
  console.log('=====================================');
  console.log('This script will DELETE ALL operational data from the database:');
  console.log('');
  console.log('❌ WILL BE DELETED:');
  console.log('   • All consultant records');
  console.log('   • All timesheet entries');
  console.log('   • All invoice records');
  console.log('   • All employee records');
  console.log('   • All payment records');
  console.log('   • All tracking data (Green Card, H1B)');
  console.log('   • All file attachments');
  console.log('   • All comments and audit logs');
  console.log('');
  console.log('✅ WILL BE PRESERVED:');
  console.log('   • User accounts and authentication');
  console.log('   • System configuration settings');
  console.log('   • Company and contact information');
  console.log('   • Exchange rate data');
  console.log('');
  console.log('⚠️  THIS ACTION IS IRREVERSIBLE!');
  console.log('');

  const answer1 = await askQuestion('Do you want to proceed with the database cleanup? (yes/no): ');
  
  if (answer1.toLowerCase() !== 'yes') {
    console.log('❌ Database cleanup cancelled.');
    return false;
  }

  const answer2 = await askQuestion('Are you absolutely sure? Type "DELETE ALL DATA" to confirm: ');
  
  if (answer2 !== 'DELETE ALL DATA') {
    console.log('❌ Database cleanup cancelled. Confirmation text did not match.');
    return false;
  }

  return true;
}

async function getTableCounts() {
  console.log('📊 Getting current data counts...');
  
  const tables = [
    'consultants',
    'timesheets', 
    'invoices',
    'employees',
    'consultant_payments',
    'employee_salaries',
    'advances',
    'green_card_tracking',
    'h1b_tracking',
    'file_attachments',
    'comments',
    'users',
    'companies'
  ];

  const counts = {};
  
  for (const table of tables) {
    try {
      const { count, error } = await supabase
        .from(table)
        .select('*', { count: 'exact', head: true });
      
      if (error) {
        console.warn(`⚠️  Could not get count for ${table}: ${error.message}`);
        counts[table] = 'unknown';
      } else {
        counts[table] = count || 0;
      }
    } catch (err) {
      console.warn(`⚠️  Could not get count for ${table}: ${err.message}`);
      counts[table] = 'unknown';
    }
  }

  return counts;
}

async function executeCleanup() {
  console.log('\n🧹 Starting database cleanup...');
  
  try {
    // Read the SQL cleanup script
    const sqlPath = path.join(__dirname, 'database-cleanup.sql');
    const sqlScript = fs.readFileSync(sqlPath, 'utf8');
    
    // Execute the cleanup script
    console.log('📝 Executing cleanup script...');
    
    // Split the script into individual statements and execute them
    const statements = sqlScript
      .split(';')
      .map(stmt => stmt.trim())
      .filter(stmt => stmt.length > 0 && !stmt.startsWith('--'));
    
    for (const statement of statements) {
      if (statement.includes('DELETE FROM') || statement.includes('VACUUM')) {
        const { error } = await supabase.rpc('exec_sql', { 
          sql_query: statement + ';' 
        });
        
        if (error) {
          console.error(`❌ Error executing statement: ${statement}`);
          console.error(`   Error: ${error.message}`);
        } else {
          console.log(`✅ Executed: ${statement.substring(0, 50)}...`);
        }
      }
    }
    
    console.log('\n✅ Database cleanup completed successfully!');
    return true;
    
  } catch (error) {
    console.error('❌ Error during cleanup:', error);
    return false;
  }
}

async function main() {
  try {
    console.log('🔍 Connecting to database...');
    
    // Test connection
    const { data, error } = await supabase
      .from('users')
      .select('id')
      .limit(1);
    
    if (error) {
      console.error('❌ Failed to connect to database:', error.message);
      process.exit(1);
    }
    
    console.log('✅ Database connection successful');
    
    // Get current data counts
    const beforeCounts = await getTableCounts();
    
    console.log('\n📊 Current data summary:');
    Object.entries(beforeCounts).forEach(([table, count]) => {
      console.log(`   ${table}: ${count} records`);
    });
    
    // Confirm cleanup
    const confirmed = await confirmCleanup();
    
    if (!confirmed) {
      console.log('\n👋 Cleanup cancelled. No changes made.');
      process.exit(0);
    }
    
    // Execute cleanup
    const success = await executeCleanup();
    
    if (success) {
      // Get final counts
      const afterCounts = await getTableCounts();
      
      console.log('\n📊 Final data summary:');
      Object.entries(afterCounts).forEach(([table, count]) => {
        console.log(`   ${table}: ${count} records`);
      });
      
      console.log('\n🎉 Database cleanup completed successfully!');
      console.log('   The system is now ready for fresh data entry.');
    } else {
      console.log('\n❌ Database cleanup failed. Please check the errors above.');
      process.exit(1);
    }
    
  } catch (error) {
    console.error('❌ Unexpected error:', error);
    process.exit(1);
  } finally {
    rl.close();
  }
}

// Run the script
main();
