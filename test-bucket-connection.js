// Test script to verify Supabase storage bucket connection
import { createClient } from '@supabase/supabase-js';

// Initialize Supabase client (you'll need to replace with your actual values)
const supabaseUrl = 'https://yppyiisuvytbblusvtoh.supabase.co';
const supabaseKey = 'your-anon-key-here'; // Replace with actual anon key

const supabase = createClient(supabaseUrl, supabaseKey);

async function testBucketConnection() {
  console.log('🔍 Testing Supabase storage bucket connection...');
  
  try {
    // Test 1: List buckets
    console.log('\n📋 Listing available buckets...');
    const { data: buckets, error: bucketsError } = await supabase.storage.listBuckets();
    
    if (bucketsError) {
      console.error('❌ Error listing buckets:', bucketsError);
      return;
    }
    
    console.log('✅ Available buckets:', buckets.map(b => b.name));
    
    // Test 2: Check if invoice-pdfs bucket exists
    const invoiceBucket = buckets.find(b => b.name === 'invoice-pdfs');
    if (!invoiceBucket) {
      console.error('❌ invoice-pdfs bucket not found!');
      return;
    }
    
    console.log('✅ invoice-pdfs bucket found:', invoiceBucket);
    
    // Test 3: Try to list files in the bucket
    console.log('\n📁 Listing files in invoice-pdfs bucket...');
    const { data: files, error: filesError } = await supabase.storage
      .from('invoice-pdfs')
      .list();
    
    if (filesError) {
      console.error('❌ Error listing files:', filesError);
      return;
    }
    
    console.log(`✅ Found ${files.length} files in invoice-pdfs bucket`);
    if (files.length > 0) {
      console.log('📄 Sample files:', files.slice(0, 3).map(f => f.name));
    }
    
    // Test 4: Create a test blob and try to upload
    console.log('\n📤 Testing file upload...');
    const testContent = 'This is a test file for bucket verification';
    const testBlob = new Blob([testContent], { type: 'text/plain' });
    const testFilename = `test-${Date.now()}.txt`;
    
    const { data: uploadData, error: uploadError } = await supabase.storage
      .from('invoice-pdfs')
      .upload(testFilename, testBlob);
    
    if (uploadError) {
      console.error('❌ Upload test failed:', uploadError);
      return;
    }
    
    console.log('✅ Test file uploaded successfully:', uploadData.path);
    
    // Test 5: Generate public URL
    const { data: urlData } = supabase.storage
      .from('invoice-pdfs')
      .getPublicUrl(uploadData.path);
    
    console.log('✅ Public URL generated:', urlData.publicUrl);
    
    // Test 6: Clean up test file
    const { error: deleteError } = await supabase.storage
      .from('invoice-pdfs')
      .remove([testFilename]);
    
    if (deleteError) {
      console.warn('⚠️ Warning: Could not delete test file:', deleteError);
    } else {
      console.log('✅ Test file cleaned up successfully');
    }
    
    console.log('\n🎉 All bucket tests passed! The invoice-pdfs bucket is working correctly.');
    
  } catch (error) {
    console.error('❌ Unexpected error during bucket test:', error);
  }
}

// Run the test
testBucketConnection();
