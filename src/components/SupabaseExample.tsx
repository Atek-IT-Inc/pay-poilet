import React, { useState, useEffect } from 'react';
import { supabase } from '../lib/supabase';
import { useAuth } from '../context/AuthContext';

interface ExampleData {
  id: string;
  name: string;
  email: string;
  created_at: string;
}

export default function SupabaseExample() {
  const [data, setData] = useState<ExampleData[]>([]);
  const [loading, setLoading] = useState(false);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const { user, isAuthenticated } = useAuth();

  // Fetch data from Supabase
  const fetchData = async () => {
    setLoading(true);
    try {
      const { data: result, error } = await supabase
        .from('example_table') // Replace with your actual table name
        .select('*')
        .order('created_at', { ascending: false });

      if (error) {
        console.error('Error fetching data:', error);
      } else {
        setData(result || []);
      }
    } catch (error) {
      console.error('Unexpected error:', error);
    } finally {
      setLoading(false);
    }
  };

  // Insert new data
  const insertData = async () => {
    if (!newName || !newEmail) return;

    try {
      const { data: result, error } = await supabase
        .from('example_table') // Replace with your actual table name
        .insert([
          {
            name: newName,
            email: newEmail,
            user_id: user?.id // Associate with current user
          }
        ])
        .select();

      if (error) {
        console.error('Error inserting data:', error);
      } else {
        setNewName('');
        setNewEmail('');
        fetchData(); // Refresh the list
      }
    } catch (error) {
      console.error('Unexpected error:', error);
    }
  };

  // Delete data
  const deleteData = async (id: string) => {
    try {
      const { error } = await supabase
        .from('example_table') // Replace with your actual table name
        .delete()
        .eq('id', id);

      if (error) {
        console.error('Error deleting data:', error);
      } else {
        fetchData(); // Refresh the list
      }
    } catch (error) {
      console.error('Unexpected error:', error);
    }
  };

  useEffect(() => {
    if (isAuthenticated) {
      fetchData();
    }
  }, [isAuthenticated]);

  if (!isAuthenticated) {
    return (
      <div className="p-6 bg-yellow-50 border border-yellow-200 rounded-lg">
        <p className="text-yellow-800">Please log in to see Supabase data examples.</p>
      </div>
    );
  }

  return (
    <div className="p-6 space-y-6">
      <div className="bg-white rounded-lg shadow p-6">
        <h2 className="text-2xl font-bold mb-4">Supabase Integration Example</h2>
        <p className="text-gray-600 mb-4">
          This component demonstrates basic CRUD operations with Supabase.
          Current user: {user?.email}
        </p>

        {/* Add new data form */}
        <div className="mb-6 p-4 bg-gray-50 rounded-lg">
          <h3 className="text-lg font-semibold mb-3">Add New Record</h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <input
              type="text"
              placeholder="Name"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <input
              type="email"
              placeholder="Email"
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              className="px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500"
            />
            <button
              onClick={insertData}
              disabled={!newName || !newEmail}
              className="px-4 py-2 bg-blue-600 text-white rounded-md hover:bg-blue-700 disabled:opacity-50 disabled:cursor-not-allowed"
            >
              Add Record
            </button>
          </div>
        </div>

        {/* Data list */}
        <div>
          <div className="flex justify-between items-center mb-4">
            <h3 className="text-lg font-semibold">Records</h3>
            <button
              onClick={fetchData}
              disabled={loading}
              className="px-4 py-2 bg-gray-600 text-white rounded-md hover:bg-gray-700 disabled:opacity-50"
            >
              {loading ? 'Loading...' : 'Refresh'}
            </button>
          </div>

          {loading ? (
            <div className="text-center py-4">Loading...</div>
          ) : data.length === 0 ? (
            <div className="text-center py-4 text-gray-500">
              No records found. Add some data to get started!
            </div>
          ) : (
            <div className="space-y-2">
              {data.map((item) => (
                <div
                  key={item.id}
                  className="flex justify-between items-center p-3 bg-gray-50 rounded-lg"
                >
                  <div>
                    <div className="font-medium">{item.name}</div>
                    <div className="text-sm text-gray-600">{item.email}</div>
                    <div className="text-xs text-gray-400">
                      {new Date(item.created_at).toLocaleString()}
                    </div>
                  </div>
                  <button
                    onClick={() => deleteData(item.id)}
                    className="px-3 py-1 bg-red-600 text-white text-sm rounded hover:bg-red-700"
                  >
                    Delete
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Instructions */}
      <div className="bg-blue-50 border border-blue-200 rounded-lg p-4">
        <h4 className="font-semibold text-blue-800 mb-2">Setup Instructions:</h4>
        <ol className="text-sm text-blue-700 space-y-1">
          <li>1. Create a table called 'example_table' in your Supabase dashboard</li>
          <li>2. Add columns: id (uuid, primary key), name (text), email (text), user_id (uuid), created_at (timestamp)</li>
          <li>3. Enable Row Level Security (RLS) on the table</li>
          <li>4. Add RLS policies to allow users to manage their own data</li>
          <li>5. Replace 'example_table' in this component with your actual table name</li>
        </ol>
      </div>
    </div>
  );
}
