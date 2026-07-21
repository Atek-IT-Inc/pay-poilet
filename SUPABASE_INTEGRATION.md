# Supabase Integration Guide

This document provides a comprehensive guide on how to use Supabase in your React application.

## Setup Complete ✅

The following has been configured in your project:

1. **Supabase Client Library**: `@supabase/supabase-js` installed
2. **Environment Variables**: Configured in `.env` file
3. **Supabase Client**: Centralized configuration in `src/lib/supabase.ts`
4. **Authentication Context**: Updated to use Supabase Auth
5. **Login Page**: Modified to work with email/password authentication

## Environment Variables

Your Supabase credentials are stored in `.env`:

```env
VITE_SUPABASE_URL=https://yppyiisuvytbblusvtoh.supabase.co
VITE_SUPABASE_ANON_KEY=eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...
```

## Basic Usage Examples

### 1. Authentication

The authentication is already integrated into your `AuthContext`. Here's how to use it:

```tsx
import { useAuth } from '../context/AuthContext';

function MyComponent() {
  const { user, isAuthenticated, login, logout, signUp } = useAuth();

  const handleLogin = async () => {
    const result = await login('user@example.com', 'password');
    if (result.success) {
      console.log('Login successful');
    } else {
      console.error('Login failed:', result.error);
    }
  };

  const handleSignUp = async () => {
    const result = await signUp('user@example.com', 'password');
    if (result.success) {
      console.log('Sign up successful');
    } else {
      console.error('Sign up failed:', result.error);
    }
  };

  return (
    <div>
      {isAuthenticated ? (
        <div>
          <p>Welcome, {user?.email}</p>
          <button onClick={logout}>Logout</button>
        </div>
      ) : (
        <div>
          <button onClick={handleLogin}>Login</button>
          <button onClick={handleSignUp}>Sign Up</button>
        </div>
      )}
    </div>
  );
}
```

### 2. Database Operations

```tsx
import { supabase } from '../lib/supabase';

// Create a new record
const createConsultant = async (consultantData: any) => {
  const { data, error } = await supabase
    .from('consultants')
    .insert([consultantData])
    .select();

  if (error) {
    console.error('Error creating consultant:', error);
    return null;
  }
  
  return data;
};

// Read records
const getConsultants = async () => {
  const { data, error } = await supabase
    .from('consultants')
    .select('*');

  if (error) {
    console.error('Error fetching consultants:', error);
    return [];
  }
  
  return data;
};

// Update a record
const updateConsultant = async (id: string, updates: any) => {
  const { data, error } = await supabase
    .from('consultants')
    .update(updates)
    .eq('id', id)
    .select();

  if (error) {
    console.error('Error updating consultant:', error);
    return null;
  }
  
  return data;
};

// Delete a record
const deleteConsultant = async (id: string) => {
  const { error } = await supabase
    .from('consultants')
    .delete()
    .eq('id', id);

  if (error) {
    console.error('Error deleting consultant:', error);
    return false;
  }
  
  return true;
};
```

### 3. Real-time Subscriptions

```tsx
import { useEffect, useState } from 'react';
import { supabase } from '../lib/supabase';

function ConsultantsList() {
  const [consultants, setConsultants] = useState([]);

  useEffect(() => {
    // Fetch initial data
    const fetchConsultants = async () => {
      const { data } = await supabase
        .from('consultants')
        .select('*');
      
      if (data) {
        setConsultants(data);
      }
    };

    fetchConsultants();

    // Subscribe to real-time changes
    const subscription = supabase
      .channel('consultants')
      .on('postgres_changes', 
        { event: '*', schema: 'public', table: 'consultants' },
        (payload) => {
          console.log('Change received!', payload);
          
          if (payload.eventType === 'INSERT') {
            setConsultants(prev => [...prev, payload.new]);
          } else if (payload.eventType === 'UPDATE') {
            setConsultants(prev => 
              prev.map(item => 
                item.id === payload.new.id ? payload.new : item
              )
            );
          } else if (payload.eventType === 'DELETE') {
            setConsultants(prev => 
              prev.filter(item => item.id !== payload.old.id)
            );
          }
        }
      )
      .subscribe();

    // Cleanup subscription
    return () => {
      subscription.unsubscribe();
    };
  }, []);

  return (
    <div>
      {consultants.map(consultant => (
        <div key={consultant.id}>{consultant.name}</div>
      ))}
    </div>
  );
}
```

## Next Steps

1. **Set up your database schema** in the Supabase dashboard
2. **Configure Row Level Security (RLS)** for your tables
3. **Create your database tables** (consultants, timesheets, invoices, etc.)
4. **Update your components** to use the Supabase client for data operations
5. **Test the authentication flow** by creating a user account

## Security Best Practices

1. **Never expose your service key** in client-side code
2. **Use Row Level Security (RLS)** to protect your data
3. **Validate user permissions** before performing operations
4. **Use environment variables** for sensitive configuration

## Troubleshooting

- Check the browser console for any Supabase errors
- Verify your environment variables are correctly set
- Ensure your Supabase project is active and accessible
- Check the Supabase dashboard for authentication and database logs
