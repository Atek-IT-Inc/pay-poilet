import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

const supabaseUrl = process.env.VITE_SUPABASE_URL;
const supabaseAnonKey = process.env.VITE_SUPABASE_ANON_KEY;

if (!supabaseUrl || !supabaseAnonKey) {
  console.error('Missing Supabase configuration');
  console.log('VITE_SUPABASE_URL:', supabaseUrl);
  console.log('VITE_SUPABASE_ANON_KEY:', supabaseAnonKey ? 'Present' : 'Missing');
  process.exit(1);
}

const supabase = createClient(supabaseUrl, supabaseAnonKey);

async function testConnection() {
  try {
    console.log('Testing Supabase connection...');
    
    // Test basic connection by querying existing tables
    const { data, error } = await supabase
      .from('consultants')
      .select('id')
      .limit(1);
    
    if (error) {
      console.error('Connection test failed:', error);
      return false;
    }
    
    console.log('✅ Database connection successful');
    
    // Check if tracking tables exist
    const { data: gcData, error: gcError } = await supabase
      .from('green_card_tracking')
      .select('id')
      .limit(1);

    if (gcError) {
      console.log('❌ green_card_tracking table does not exist:', gcError.message);
    } else {
      console.log('✅ green_card_tracking table exists');
    }

    const { data: h1bData, error: h1bError } = await supabase
      .from('h1b_tracking')
      .select('id')
      .limit(1);
    
    if (h1bError) {
      console.log('❌ h1b_tracking table does not exist:', h1bError.message);
    } else {
      console.log('✅ h1b_tracking table exists');
    }
    
    return true;
  } catch (err) {
    console.error('Connection test error:', err);
    return false;
  }
}

testConnection();
