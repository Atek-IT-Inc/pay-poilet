import { createClient } from '@supabase/supabase-js';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Load environment variables
const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseServiceKey = process.env.SUPABASE_SERVICE_KEY || process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseServiceKey) {
  console.error('Missing Supabase configuration');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseServiceKey);

async function runMigration(migrationFile) {
  try {
    console.log(`Running migration: ${migrationFile}`);
    
    const migrationPath = path.join(__dirname, '..', 'supabase', 'migrations', migrationFile);
    const sql = fs.readFileSync(migrationPath, 'utf8');
    
    const { data, error } = await supabase.rpc('exec_sql', { sql_query: sql });
    
    if (error) {
      console.error(`Error running migration ${migrationFile}:`, error);
      return false;
    }
    
    console.log(`✅ Migration ${migrationFile} completed successfully`);
    return true;
  } catch (err) {
    console.error(`Error reading migration file ${migrationFile}:`, err);
    return false;
  }
}

async function runMigrations() {
  const migrations = [
    '20250708_create_green_card_tracking.sql',
    '20250708_create_h1b_tracking.sql'
  ];
  
  console.log('Starting database migrations...');
  
  for (const migration of migrations) {
    const success = await runMigration(migration);
    if (!success) {
      console.error('Migration failed, stopping...');
      process.exit(1);
    }
  }
  
  console.log('✅ All migrations completed successfully!');
}

// Alternative approach: Direct SQL execution
async function runMigrationsDirectly() {
  try {
    console.log('Running migrations directly...');
    
    // Green Card Tracking table
    const greenCardSql = fs.readFileSync(
      path.join(__dirname, '..', 'supabase', 'migrations', '20250708_create_green_card_tracking.sql'),
      'utf8'
    );
    
    const { error: gcError } = await supabase.rpc('exec_sql', { sql_query: greenCardSql });
    if (gcError) {
      console.error('Error creating green_card_tracking table:', gcError);
    } else {
      console.log('✅ Green Card Tracking table created');
    }
    
    // H1B Tracking table
    const h1bSql = fs.readFileSync(
      path.join(__dirname, '..', 'supabase', 'migrations', '20250708_create_h1b_tracking.sql'),
      'utf8'
    );
    
    const { error: h1bError } = await supabase.rpc('exec_sql', { sql_query: h1bSql });
    if (h1bError) {
      console.error('Error creating h1b_tracking table:', h1bError);
    } else {
      console.log('✅ H1B Tracking table created');
    }
    
  } catch (err) {
    console.error('Error running migrations:', err);
  }
}

// Run migrations
runMigrationsDirectly();
