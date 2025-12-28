
(function() {
  'use strict';

  if (window.__pageTextExtracted) {
    console.log('Text already extracted for this page');
    return;
  }

  const MAX_TEXT_LENGTH = 100000; // Limit to prevent excessive processing
  const MAX_HIGHLIGHTS = 50; // Limit highlights to avoid performance issues

  /**
   * Efficiently extract visible text from the page without cloning DOM
   */
  function extractPageText() {
    const textNodes = [];
    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: node => {
          const parent = node.parentElement;
          if (!parent) return NodeFilter.FILTER_REJECT;

          // Skip unwanted elements
          const tagName = parent.tagName.toLowerCase();
          if (['script', 'style', 'nav', 'header', 'footer', 'iframe', 'noscript'].includes(tagName)) {
            return NodeFilter.FILTER_REJECT;
          }

          // Skip by role or class
          const role = parent.getAttribute('role');
          if (['navigation', 'banner', 'complementary'].includes(role)) {
            return NodeFilter.FILTER_REJECT;
          }

          const className = parent.className.toLowerCase();
          if (className.includes('ad') || className.includes('advertisement') ||
              className.includes('sidebar') || className.includes('comments') ||
              parent.id === 'comments') {
            return NodeFilter.FILTER_REJECT;
          }

          // Skip hidden elements
          const style = window.getComputedStyle(parent);
          if (style.display === 'none' || style.visibility === 'hidden') {
            return NodeFilter.FILTER_REJECT;
          }

          return node.textContent.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT;
        }
      }
    );

    let node;
    while ((node = walker.nextNode()) && textNodes.length < 10000) { // Safety limit
      textNodes.push(node.textContent.trim());
    }

    let text = textNodes.join(' ');

    // Clean up text efficiently
    text = text.replace(/\s+/g, ' ').replace(/\n\s*\n/g, '\n').trim();

    // Truncate if too long
    if (text.length > MAX_TEXT_LENGTH) {
      text = text.substring(0, MAX_TEXT_LENGTH) + '...';
    }

    return text;
  }

  /**
   * Get page metadata
   */
  function getPageMetadata() {
    return {
      title: document.title || '',
      url: window.location.href || '',
      description: document.querySelector('meta[name="description"]')?.content || '',
      author: document.querySelector('meta[name="author"]')?.content || '',
      publishDate: document.querySelector('meta[property="article:published_time"]')?.content || '',
      wordCount: null // Calculated later
    };
  }

  /**
   * Main extraction function with caching
   */
  function extractAndSend() {
    try {
      console.log('Starting efficient text extraction...');

      const text = extractPageText();
      const metadata = getPageMetadata();
      metadata.wordCount = text.split(/\s+/).filter(word => word).length;

      const extractedData = {
        text: text,
        metadata: metadata,
        timestamp: new Date().toISOString()
      };

      console.log(`Extracted ${metadata.wordCount} words from page`);

      // Store efficiently
      sessionStorage.setItem('extractedPageText', JSON.stringify(extractedData));
      window.__pageTextExtracted = true;
      window.__extractedData = extractedData;

      return extractedData;

    } catch (error) {
      console.error('Error extracting page text:', error);
      return null;
    }
  }

  /**
   * Remove existing highlights
   */
  function removeHighlights() {
    document.querySelectorAll('.rag-highlight').forEach(el => {
      const parent = el.parentNode;
      if (parent) {
        parent.replaceChild(document.createTextNode(el.textContent), el);
        parent.normalize(); // Merge adjacent text nodes
      }
    });
  }

  /**
   * Add CSS for highlights if not already added
   */
  function ensureHighlightStyles() {
    if (document.getElementById('rag-highlight-styles')) return;
    
    const style = document.createElement('style');
    style.id = 'rag-highlight-styles';
    style.textContent = `
      .rag-highlight {
        background-color: #ffeb3b !important;
        color: #000 !important;
        padding: 2px 4px !important;
        border-radius: 3px !important;
        font-weight: 500 !important;
        box-shadow: 0 1px 3px rgba(0, 0, 0, 0.2) !important;
        transition: background-color 0.2s ease !important;
      }
      .rag-highlight:hover {
        background-color: #ffd54f !important;
      }
    `;
    document.head.appendChild(style);
  }

  /**
   * Extract meaningful keywords from source text for highlighting
   */
  function extractKeywords(text, maxWords = 10) {
    // Remove common stop words and extract meaningful words
    const stopWords = new Set(['the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of', 'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'have', 'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should', 'may', 'might', 'can', 'this', 'that', 'these', 'those', 'i', 'you', 'he', 'she', 'it', 'we', 'they']);
    
    // Extract words (3+ characters, alphanumeric)
    const words = text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .split(/\s+/)
      .filter(word => word.length >= 3 && !stopWords.has(word))
      .filter((word, index, arr) => arr.indexOf(word) === index); // Remove duplicates
    
    // Return most relevant words (longer words first, then by frequency)
    return words.slice(0, maxWords);
  }

  /**
   * Normalize text for comparison (remove extra whitespace, punctuation)
   */
  function normalizeText(text) {
    return text.toLowerCase()
      .replace(/[^\w\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  /**
   * Find best match position in text for a search phrase
   */
  function findBestMatch(text, searchPhrase) {
    const normalizedText = normalizeText(text);
    const normalizedSearch = normalizeText(searchPhrase);
    
    // Try exact normalized match first
    let index = normalizedText.indexOf(normalizedSearch);
    if (index !== -1) {
      // Find corresponding position in original text
      const beforeNormalized = normalizedText.substring(0, index);
      const beforeOriginal = text.substring(0, Math.min(index * 2, text.length));
      // Approximate position (not perfect but good enough)
      return text.toLowerCase().indexOf(searchPhrase.toLowerCase());
    }
    
    // Try word-by-word matching
    const searchWords = normalizedSearch.split(/\s+/).filter(w => w.length >= 3);
    if (searchWords.length === 0) return -1;
    
    // Find position where most words match
    let bestIndex = -1;
    let bestScore = 0;
    
    for (let i = 0; i <= normalizedText.length - normalizedSearch.length; i++) {
      const segment = normalizedText.substring(i, i + normalizedSearch.length);
      const segmentWords = segment.split(/\s+/);
      const matchCount = searchWords.filter(word => segmentWords.some(sw => sw.includes(word) || word.includes(sw))).length;
      
      if (matchCount > bestScore) {
        bestScore = matchCount;
        bestIndex = i;
      }
    }
    
    if (bestScore >= Math.min(3, searchWords.length)) {
      return text.toLowerCase().indexOf(normalizedText.substring(bestIndex, bestIndex + Math.min(50, normalizedSearch.length)));
    }
    
    return -1;
  }

  /**
   * Highlight a single text node
   */
  function highlightInNode(node, searchText) {
    const text = node.textContent;
    const lowerText = text.toLowerCase();
    const lowerSearch = searchText.toLowerCase();
    
    // Skip if already highlighted or too short
    if (node.parentElement?.classList.contains('rag-highlight') || text.length < 3) {
      return false;
    }
    
    // Try to find the search text
    let index = findBestMatch(text, searchText);
    
    // If not found, try with normalized versions
    if (index === -1) {
      index = lowerText.indexOf(lowerSearch);
    }
    
    // If still not found, try finding key phrases
    if (index === -1 && searchText.length > 20) {
      const keywords = extractKeywords(searchText, 5);
      for (const keyword of keywords) {
        index = lowerText.indexOf(keyword);
        if (index !== -1) {
          searchText = keyword; // Use keyword for highlighting
          break;
        }
      }
    }
    
    if (index === -1) return false;
    
    // Calculate actual match length (handle case differences)
    const matchLength = Math.min(searchText.length, text.length - index);
    const beforeText = text.substring(0, index);
    const highlightText = text.substring(index, index + matchLength);
    const afterText = text.substring(index + matchLength);
    
    // Create highlight element
    const fragment = document.createDocumentFragment();
    if (beforeText) fragment.appendChild(document.createTextNode(beforeText));
    
    const highlight = document.createElement('span');
    highlight.className = 'rag-highlight';
    highlight.textContent = highlightText;
    fragment.appendChild(highlight);
    
    if (afterText) fragment.appendChild(document.createTextNode(afterText));
    
    // Replace the node
    try {
      node.parentNode.replaceChild(fragment, node);
      return true;
    } catch (error) {
      console.error('Error highlighting node:', error);
      return false;
    }
  }

  /**
   * Improved highlighting function with better matching
   */
  function highlightText(searchText) {
    if (!searchText || typeof searchText !== 'string') return;

    const lowerSearch = searchText.toLowerCase();
    let highlightCount = 0;

    // Remove existing highlights efficiently
    document.querySelectorAll('.rag-highlight').forEach(el => {
      el.replaceWith(...el.childNodes);
    });

    const walker = document.createTreeWalker(
      document.body,
      NodeFilter.SHOW_TEXT,
      {
        acceptNode: node => {
          if (highlightCount >= MAX_HIGHLIGHTS) return NodeFilter.FILTER_REJECT;
          const parent = node.parentElement;
          if (!parent || ['script', 'style'].includes(parent.tagName.toLowerCase())) {
            return NodeFilter.FILTER_REJECT;
          }
          return node.textContent.toLowerCase().includes(lowerSearch)
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_REJECT;
        }
      }
    );

    let node;
    let firstHighlight = null;

    while ((node = walker.nextNode()) && highlightCount < MAX_HIGHLIGHTS) {
      const text = node.textContent;
      const index = text.toLowerCase().indexOf(lowerSearch);

      if (index !== -1) {
        const beforeText = text.substring(0, index);
        const highlightText = text.substring(index, index + searchText.length);
        const afterText = text.substring(index + searchText.length);

        const fragment = document.createDocumentFragment();
        if (beforeText) fragment.appendChild(document.createTextNode(beforeText));

        const highlight = document.createElement('span');
        highlight.className = 'rag-highlight';
        highlight.style.backgroundColor = '#ffeb3b';
        highlight.style.padding = '2px';
        highlight.textContent = highlightText;
        fragment.appendChild(highlight);

        if (afterText) fragment.appendChild(document.createTextNode(afterText));

        node.parentNode.replaceChild(fragment, node);
        highlightCount++;
        if (!firstHighlight) firstHighlight = highlight;
      }
    }

    if (firstHighlight) {
      firstHighlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }

  // Wait for page load
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', extractAndSend);
  } else {
    extractAndSend();
  }

  // Combined message listener
  if (typeof chrome !== 'undefined' && chrome.runtime) {
    chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
      switch (request.type) {
        case 'GET_PAGE_TEXT':
          if (window.__extractedData) {
            sendResponse({ success: true, data: window.__extractedData });
          } else {
            const stored = sessionStorage.getItem('extractedPageText');
            if (stored) {
              try {
                sendResponse({ success: true, data: JSON.parse(stored) });
              } catch (e) {
                sendResponse({ success: false, message: 'Invalid stored data' });
              }
            } else {
              sendResponse({ success: false, message: 'Text not yet extracted' });
            }
          }
          break;

        case 'HIGHLIGHT_TEXT':
          highlightText(request.text);
          sendResponse({ success: true });
          break;

        default:
          sendResponse({ success: false, message: 'Unknown request type' });
      }
      return true; // Keep message channel open for async response
    });
  }

})();
  