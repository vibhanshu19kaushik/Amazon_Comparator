const axios = require('axios');
const { parse } = require('csv-parse/sync');

const SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/1K5T9ZrwqWsgIyOSLce7hHGoYgHrM-nQtJly9leKYiTM/export?format=csv`;

async function testSheet() {
    try {
        console.log('📊 Testing Google Sheet access...');
        const response = await axios.get(SHEET_CSV_URL);
        const csvData = response.data;
        
        console.log('✅ CSV downloaded successfully');
        console.log('Raw CSV (first 500 chars):', csvData.substring(0, 500));
        
        // Parse CSV
        const records = parse(csvData, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
            relax_quotes: true
        });

        console.log(`\n📋 Found ${records.length} rows`);
        
        if (records.length > 0) {
            console.log('Headers:', Object.keys(records[0]));
            
            console.log('\n🔍 First 3 rows:');
            records.slice(0, 3).forEach((row, i) => {
                console.log(`Row ${i+1}:`, JSON.stringify(row));
            });
            
            // Check for our specific filter
            console.log('\n🎯 Looking for: Category=Clothing, Gender=Women, AgeGroup=Adults');
            const matches = records.filter(row => {
                const cat = (row.Category || row.category || '').toString().trim();
                const gen = (row.Gender || row.gender || '').toString().trim();
                const age = (row.AgeGroup || row['Age Group'] || row.agegroup || '').toString().trim();
                
                return cat === 'Clothing' && gen === 'Women' && age === 'Adults';
            });
            
            console.log(`Found ${matches.length} matching rows`);
            matches.forEach(match => {
                console.log('Match:', match);
            });
        }
        
    } catch (error) {
        console.error('❌ Error:', error.message);
    }
}

testSheet();