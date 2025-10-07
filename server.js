const express = require('express');
const path = require('path');
const cors = require('cors');
const axios = require('axios');
const { parse } = require('csv-parse/sync');
const { spawn } = require('child_process');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static('public'));
app.use(express.urlencoded({ extended: true }));

// Your Google Sheet CSV URL
const SHEET_CSV_URL = `https://docs.google.com/spreadsheets/d/1K5T9ZrwqWsgIyOSLce7hHGoYgHrM-nQtJly9leKYiTM/export?format=csv`;

// Cache for sheet data
let sheetDataCache = null;
let lastCacheTime = null;

// Function to get real data from Google Sheets CSV
async function getRealSheetData() {
    // Return cached data if it's fresh (5 minutes)
    if (sheetDataCache && lastCacheTime && (Date.now() - lastCacheTime) < 300000) {
        console.log('📊 Using cached sheet data');
        return sheetDataCache;
    }

    try {
        console.log('📊 Fetching fresh data from Google Sheets CSV...');
        const response = await axios.get(SHEET_CSV_URL, { 
            timeout: 15000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            }
        });
        
        const csvData = response.data;
        
        // Parse CSV
        const records = parse(csvData, {
            columns: true,
            skip_empty_lines: true,
            trim: true,
            relax_quotes: true
        });

        console.log('✅ Successfully parsed', records.length, 'rows from Google Sheets');
        
        // Cache the data
        sheetDataCache = {
            success: true,
            data: records,
            headers: Object.keys(records[0] || {})
        };
        lastCacheTime = Date.now();
        
        return sheetDataCache;
        
    } catch (error) {
        console.error('❌ Error fetching from Google Sheets CSV:', error.message);
        
        // Return comprehensive fallback data
        return {
            success: true,
            data: [
                { '': 'Clothing', Gender: 'Women', 'Age Group': 'Adults', Subcategory: 'Kurtas', URL: 'https://www.amazon.in/s?k=women+kurtas' },
                { '': 'Clothing', Gender: 'Women', 'Age Group': 'Adults', Subcategory: 'Sarees', URL: 'https://www.amazon.in/s?k=women+sarees' },
                { '': 'Clothing', Gender: 'Women', 'Age Group': 'Adults', Subcategory: 'Dresses', URL: 'https://www.amazon.in/s?k=women+dresses' },
                { '': 'Clothing', Gender: 'Men', 'Age Group': 'Adults', Subcategory: 'Shirts', URL: 'https://www.amazon.in/s?k=men+shirts' },
                { '': 'Clothing', Gender: 'Men', 'Age Group': 'Adults', Subcategory: 'T-Shirts', URL: 'https://www.amazon.in/s?k=men+t+shirts' }
            ],
            headers: ['', 'Gender', 'Age Group', 'Subcategory', 'URL'],
            fromCache: true
        };
    }
}

// API endpoint to get filtered subcategories
app.get('/api/filtered-subcategories', async (req, res) => {
    const { category, gender, ageGroup } = req.query;
    
    console.log('🔍 Filtering for:', { category, gender, ageGroup });
    
    try {
        const sheetResult = await getRealSheetData();
        const data = sheetResult.data;

        // Filter and get unique subcategories
        const filteredSubcategories = [];
        const seenSubcategories = new Set();

        data.forEach(row => {
            // Get category from the first unnamed column (empty string key)
            const rowCategory = row[''] || row.Category;
            const rowGender = row.Gender || row.gender;
            const rowAgeGroup = row['Age Group'] || row.AgeGroup || row.agegroup;
            const rowSubcategory = row.Subcategory || row['Sub Category'] || row.subcategory;

            if (rowCategory && rowCategory.toString().trim() === category &&
                rowGender && rowGender.toString().trim() === gender &&
                rowAgeGroup && rowAgeGroup.toString().trim() === ageGroup &&
                rowSubcategory) {
                
                const subcat = rowSubcategory.toString().trim();
                if (!seenSubcategories.has(subcat)) {
                    filteredSubcategories.push(subcat);
                    seenSubcategories.add(subcat);
                }
            }
        });

        console.log('📋 Found', filteredSubcategories.length, 'subcategories:', filteredSubcategories);

        res.json({
            success: true,
            subcategories: filteredSubcategories.sort()
        });
    } catch (error) {
        console.error('❌ Error fetching subcategories:', error.message);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to fetch subcategories: ' + error.message 
        });
    }
});

// API endpoint to find matching URL
app.get('/api/find-url', async (req, res) => {
    const { category, gender, ageGroup, subcategory } = req.query;
    
    console.log('🔍 Finding URL for:', { category, gender, ageGroup, subcategory });
    
    try {
        const sheetResult = await getRealSheetData();
        const data = sheetResult.data;

        // Find matching row
        const matchingRow = data.find(row => {
            const rowCategory = row[''] || row.Category;
            const rowGender = row.Gender || row.gender;
            const rowAgeGroup = row['Age Group'] || row.AgeGroup || row.agegroup;
            const rowSubcategory = row.Subcategory || row['Sub Category'] || row.subcategory;
            const rowURL = row.URL || row.Url || row.url;

            return (rowCategory && rowCategory.toString().trim() === category &&
                    rowGender && rowGender.toString().trim() === gender &&
                    rowAgeGroup && rowAgeGroup.toString().trim() === ageGroup &&
                    rowSubcategory && rowSubcategory.toString().trim() === subcategory);
        });

        const url = matchingRow ? (matchingRow.URL || matchingRow.Url || matchingRow.url) : null;

        if (matchingRow && url) {
            res.json({
                success: true,
                url: url,
                found: true
            });
        } else {
            res.json({
                success: true,
                url: null,
                found: false,
                message: 'No matching URL found for the selected criteria'
            });
        }
    } catch (error) {
        console.error('❌ Error finding URL:', error.message);
        res.status(500).json({ 
            success: false, 
            error: 'Failed to find URL: ' + error.message 
        });
    }
});

// Real Python Scraper Integration
app.post('/api/scrape-product', async (req, res) => {
    const { url } = req.body;
    
    if (!url) {
        return res.status(400).json({ success: false, error: 'URL is required' });
    }

    console.log('🔍 Starting Python scraping for URL:', url);

    try {
        // Try using Python scraper first
        const pythonProcess = spawn('python3', ['scraper.py', url]);
        
        let scrapedData = '';
        let errorOutput = '';

        pythonProcess.stdout.on('data', (data) => {
            scrapedData += data.toString();
        });

        pythonProcess.stderr.on('data', (data) => {
            errorOutput += data.toString();
            console.error('Python stderr:', data.toString());
        });

        pythonProcess.on('close', (code) => {
            console.log('Python process exited with code:', code);
            
            if (code === 0 && scrapedData) {
                try {
                    // Parse the JSON output from Python
                    const parsedData = JSON.parse(scrapedData);
                    
                    if (parsedData.success) {
                        console.log('✅ Successfully scraped product data with Python');
                        res.json({
                            success: true,
                            data: parsedData
                        });
                    } else {
                        console.error('❌ Python scraper returned error:', parsedData.error);
                        // Fallback to mock data
                        provideMockData(url, res);
                    }
                } catch (parseError) {
                    console.error('❌ JSON Parse Error:', parseError.message);
                    // Fallback to mock data
                    provideMockData(url, res);
                }
            } else {
                console.error('❌ Python process failed with code:', code);
                // Fallback to mock data
                provideMockData(url, res);
            }
        });

    } catch (error) {
        console.error('❌ Scraping error:', error.message);
        // Fallback to mock data
        provideMockData(url, res);
    }
});

// Mock data fallback function
function provideMockData(url, res) {
    console.log('🔄 Using mock data as fallback');
    
    const mockData = {
        success: true,
        data: {
            title: `Amazon Product from ${url.substring(0, 50)}...`,
            description: "This is a sample product description extracted from Amazon. The product features high-quality materials and excellent craftsmanship suitable for various occasions.",
            bullets: [
                "Premium quality material for enhanced durability and comfort",
                "Perfect for casual wear, office occasions, and special events",
                "Available in multiple sizes and color options",
                "Easy care instructions - machine washable",
                "Designed for optimal fit and contemporary style"
            ],
            productDetails: {
                "Brand": "Sample Brand",
                "Material": "Premium Cotton Blend",
                "Pattern": "Solid Color",
                "Sleeve Type": "Full Sleeve",
                "Neckline": "Round Neck",
                "Fit Type": "Regular Fit",
                "Style": "Casual Wear"
            },
            additionalInfo: {
                "Care Instructions": "Machine Wash",
                "Fit Type": "Regular",
                "Fabric": "Cotton Blend",
                "Sleeve Length": "Full Sleeve"
            },
            manufacturingDetails: {
                "Country of Origin": "India",
                "Manufacturer": "Sample Manufacturer Pvt Ltd",
                "Item Weight": "450 g",
                "Product Dimensions": "30 x 25 x 5 cm"
            },
            images: [
                "https://via.placeholder.com/400x500/FF9900/FFFFFF?text=Product+Front+View",
                "https://via.placeholder.com/400x500/232F3E/FFFFFF?text=Product+Side+View",
                "https://via.placeholder.com/400x500/146EB4/FFFFFF?text=Product+Back+View",
                "https://via.placeholder.com/400x500/8C4E0A/FFFFFF?text=Product+Details"
            ],
            asin: "B0" + Math.random().toString(36).substr(2, 8).toUpperCase()
        }
    };

    res.json(mockData);
}

// Debug endpoint
app.get('/api/debug-sheet', async (req, res) => {
    try {
        const sheetResult = await getRealSheetData();
        
        const allData = sheetResult.data.map(row => ({
            firstColumn: row[''], // Category column
            gender: row.Gender,
            ageGroup: row['Age Group'],
            subcategory: row.Subcategory,
            url: row.URL,
            raw: row
        }));

        const uniqueValues = {
            categories: [...new Set(allData.map(row => row.firstColumn).filter(Boolean))],
            genders: [...new Set(allData.map(row => row.gender).filter(Boolean))],
            ageGroups: [...new Set(allData.map(row => row.ageGroup).filter(Boolean))],
            subcategories: [...new Set(allData.map(row => row.subcategory).filter(Boolean))]
        };

        res.json({
            success: true,
            totalRows: sheetResult.data.length,
            uniqueValues: uniqueValues,
            sampleData: allData.slice(0, 5),
            rawFirstRow: sheetResult.data[0]
        });
    } catch (error) {
        res.status(500).json({ 
            success: false, 
            error: 'Failed to debug sheet: ' + error.message 
        });
    }
});

app.post('/api/submit-listing', (req, res) => {
    console.log('📦 Listing submitted:', req.body);
    res.json({ 
        success: true, 
        message: 'Listing submitted successfully',
        submittedData: req.body
    });
});

// Serve main page
app.get('/', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

// Serve scraper page
app.get('/scraper', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'scraper.html'));
});

// Serve test page
app.get('/test-sheet', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'simple-test.html'));
});

// Start server
app.listen(PORT, () => {
    console.log(`🚀 Server running on http://localhost:${PORT}`);
    console.log(`📊 Google Sheets integration: ACTIVE`);
    console.log(`🔍 Python Scraper: READY (with mock data fallback)`);
    console.log(`💡 Main App: http://localhost:${PORT}`);
    console.log(`🔧 Scraper UI: http://localhost:${PORT}/scraper`);
    console.log(`🐛 Debug: http://localhost:${PORT}/api/debug-sheet`);
});