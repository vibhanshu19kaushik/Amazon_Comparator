function doGet() {
  return HtmlService.createTemplateFromFile('Index')
      .evaluate()
      .setXFrameOptionsMode(HtmlService.XFrameOptionsMode.ALLOWALL)
      .setSandboxMode(HtmlService.SandboxMode.IFRAME)
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

// Add this function to get the Scraper Clean HTML content as a string
function getScraperCleanHTML() {
  return include('ScraperClean');
}

// Keep all your existing functions below...
function getSheetData() {
  try {
    const sheetId = '1K5T9ZrwqWsgIyOSLce7hHGoYgHrM-nQtJly9leKYiTM';
    const spreadsheet = SpreadsheetApp.openById(sheetId);
    const sheet = spreadsheet.getSheetByName('Category');
    
    if (!sheet) {
      throw new Error('Category sheet not found');
    }
    
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().trim());
    const rows = data.slice(1);
    
    Logger.log('Headers found: ' + headers.join(', '));
    
    const formattedData = rows.map(row => {
      const obj = {};
      headers.forEach((header, index) => {
        obj[header] = row[index] || '';
      });
      return obj;
    });
    
    return {
      success: true,
      data: formattedData,
      headers: headers
    };
  } catch (error) {
    Logger.log('Error in getSheetData: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

function findMatchingURL(category, gender, ageGroup, subcategory) {
  try {
    const sheetId = '1K5T9ZrwqWsgIyOSLce7hHGoYgHrM-nQtJly9leKYiTM';
    const spreadsheet = SpreadsheetApp.openById(sheetId);
    const sheet = spreadsheet.getSheetByName('Category');
    
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().trim());
    const rows = data.slice(1);
    
    Logger.log('Available headers: ' + headers.join(', '));
    
    // Find headers indices with flexible matching
    const categoryIndex = findHeaderIndex(headers, ['Category', 'category']);
    const genderIndex = findHeaderIndex(headers, ['Gender', 'gender']);
    const ageGroupIndex = findHeaderIndex(headers, ['AgeGroup', 'Age Group', 'agegroup', 'age group']);
    const subcategoryIndex = findHeaderIndex(headers, ['Subcategory', 'Sub Category', 'subcategory', 'sub category']);
    const urlIndex = findHeaderIndex(headers, ['URL', 'Url', 'url']);
    
    Logger.log('Indices - Category: ' + categoryIndex + ', Gender: ' + genderIndex + ', AgeGroup: ' + ageGroupIndex + ', Subcategory: ' + subcategoryIndex + ', URL: ' + urlIndex);
    
    if (categoryIndex === -1 || genderIndex === -1 || ageGroupIndex === -1 || subcategoryIndex === -1 || urlIndex === -1) {
      throw new Error('Required columns not found. Available columns: ' + headers.join(', '));
    }
    
    // Find matching row
    const matchingRow = rows.find(row => 
      row[categoryIndex] && row[categoryIndex].toString().trim() === category &&
      row[genderIndex] && row[genderIndex].toString().trim() === gender &&
      row[ageGroupIndex] && row[ageGroupIndex].toString().trim() === ageGroup &&
      row[subcategoryIndex] && row[subcategoryIndex].toString().trim() === subcategory
    );
    
    if (matchingRow && matchingRow[urlIndex]) {
      return {
        success: true,
        url: matchingRow[urlIndex],
        found: true
      };
    } else {
      return {
        success: true,
        url: null,
        found: false,
        message: 'No matching URL found for the selected criteria'
      };
    }
  } catch (error) {
    Logger.log('Error in findMatchingURL: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

function getFilteredSubcategories(category, gender, ageGroup) {
  try {
    const sheetId = '1K5T9ZrwqWsgIyOSLce7hHGoYgHrM-nQtJly9leKYiTM';
    const spreadsheet = SpreadsheetApp.openById(sheetId);
    const sheet = spreadsheet.getSheetByName('Category');
    
    const data = sheet.getDataRange().getValues();
    const headers = data[0].map(h => h.toString().trim());
    const rows = data.slice(1);
    
    Logger.log('Available headers for subcategories: ' + headers.join(', '));
    
    // Find headers indices with flexible matching
    const categoryIndex = findHeaderIndex(headers, ['Category', 'category']);
    const genderIndex = findHeaderIndex(headers, ['Gender', 'gender']);
    const ageGroupIndex = findHeaderIndex(headers, ['AgeGroup', 'Age Group', 'agegroup', 'age group']);
    const subcategoryIndex = findHeaderIndex(headers, ['Subcategory', 'Sub Category', 'subcategory', 'sub category']);
    
    Logger.log('Subcategory indices - Category: ' + categoryIndex + ', Gender: ' + genderIndex + ', AgeGroup: ' + ageGroupIndex + ', Subcategory: ' + subcategoryIndex);
    
    if (categoryIndex === -1 || genderIndex === -1 || ageGroupIndex === -1 || subcategoryIndex === -1) {
      throw new Error('Required columns not found. Available columns: ' + headers.join(', '));
    }
    
    // Filter and get unique subcategories
    const filteredSubcategories = [];
    const seenSubcategories = new Set();
    
    rows.forEach(row => {
      if (row[categoryIndex] && row[categoryIndex].toString().trim() === category &&
          row[genderIndex] && row[genderIndex].toString().trim() === gender &&
          row[ageGroupIndex] && row[ageGroupIndex].toString().trim() === ageGroup &&
          row[subcategoryIndex] &&
          !seenSubcategories.has(row[subcategoryIndex].toString().trim())) {
        const subcat = row[subcategoryIndex].toString().trim();
        filteredSubcategories.push(subcat);
        seenSubcategories.add(subcat);
      }
    });
    
    Logger.log('Found ' + filteredSubcategories.length + ' subcategories');
    
    return {
      success: true,
      subcategories: filteredSubcategories.sort()
    };
  } catch (error) {
    Logger.log('Error in getFilteredSubcategories: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

// Helper function to find header index with multiple possible names
function findHeaderIndex(headers, possibleNames) {
  for (const name of possibleNames) {
    const index = headers.findIndex(header => 
      header.toString().trim().toLowerCase() === name.toLowerCase()
    );
    if (index !== -1) return index;
  }
  return -1;
}

function submitListing(listingData) {
  try {
    Logger.log('Listing submitted:', JSON.stringify(listingData));
    
    return {
      success: true,
      message: 'Listing submitted successfully'
    };
  } catch (error) {
    Logger.log('Error in submitListing: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

// Debug function to check sheet structure
function debugSheetStructure() {
  try {
    const sheetId = '1K5T9ZrwqWsgIyOSLce7hHGoYgHrM-nQtJly9leKYiTM';
    const spreadsheet = SpreadsheetApp.openById(sheetId);
    const sheet = spreadsheet.getSheetByName('Category');
    
    const data = sheet.getDataRange().getValues();
    const headers = data[0];
    const firstFewRows = data.slice(1, 6); // First 5 data rows
    
    Logger.log('Sheet Structure Debug:');
    Logger.log('Headers: ' + headers.join(', '));
    Logger.log('First 5 rows:');
    firstFewRows.forEach((row, index) => {
      Logger.log('Row ' + (index + 1) + ': ' + row.join(', '));
    });
    
    return {
      success: true,
      headers: headers,
      sampleRows: firstFewRows
    };
  } catch (error) {
    Logger.log('Error in debugSheetStructure: ' + error.message);
    return {
      success: false,
      error: error.message
    };
  }
}

// Mock scrape function for demonstration
function scrapeProductData(url) {
  // In a real implementation, this would scrape Amazon product data
  // For now, returning mock data
  return {
    success: true,
    product_details: {
      "ASIN": "B0FDWB8BZ5",
      "Brand": "KLOSIA",
      "Material": "Polyester",
      "Pattern": "Printed",
      "Style": "Anarkali",
      "Neckline": "Round Neck",
      "Sleeve Type": "Full Sleeve"
    },
    additional_info: {
      "Care Instructions": "Machine Wash",
      "Fit Type": "Regular",
      "Fabric": "Polyester Georgette",
      "Sleeve Length": "Full Sleeve",
      "Color": "Multicolor"
    },
    manufacturing_details: {
      "Country of Origin": "India",
      "Manufacturer": "KLOSIA Fashions",
      "Package Dimensions": "30 x 25 x 5 cm",
      "Item Weight": "500 g"
    },
    title: "KLOSIA Women's Printed Anarkali Kurti with Dupatta",
    description: "Beautiful printed Anarkali kurti with dupatta. Made from premium polyester georgette fabric. Perfect for festive occasions, weddings, and parties. Features round neck, full sleeves, and elegant prints.",
    images: [
      "https://via.placeholder.com/300x400/FF9900/FFFFFF?text=Product+Image+1",
      "https://via.placeholder.com/300x400/232F3E/FFFFFF?text=Product+Image+2",
      "https://via.placeholder.com/300x400/146EB4/FFFFFF?text=Product+Image+3"
    ]
  };
}