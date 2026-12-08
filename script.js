/**
 * =====================================================
 * TROVIA
 * MAIN FRONTEND APPLICATION
 * =====================================================
 *
 * Homepage features:
 * - Supabase connection
 * - Approved property loading
 * - Rent and sale properties
 * - Property search
 * - Location and property-type filters
 * - Sorting
 * - Property photos
 * - Favourites
 * - WhatsApp contact
 * - Marketplace category navigation
 *
 * Marketplace listings and customer inquiries are
 * handled separately by marketplace.html.
 *
 * This script does not create, delete or reset
 * database tables or records.
 */

// =====================================================
// 1. SUPABASE CONFIGURATION
// =====================================================

const SUPABASE_URL =
    'https://djncwfwrjdvpcjwwzsui.supabase.co';

const SUPABASE_ANON_KEY =
    'sb_publishable_4MqW4L4i0YSmEu5AsytG7A_LwK0RPGi';

const PROPERTY_STORAGE_BUCKET = 'property-photos';

let supabaseClient = null;

try {
    if (window.supabase && window.supabase.createClient) {
        supabaseClient = window.supabase.createClient(
            SUPABASE_URL,
            SUPABASE_ANON_KEY
        );
    } else {
        console.error(
            'TROVIA: Supabase library was not loaded.'
        );
    }
} catch (error) {
    console.error(
        'TROVIA: Supabase initialization failed:',
        error
    );
}

// =====================================================
// 2. APPLICATION STATE
// =====================================================

const state = {
    properties: [],
    filteredProperties: [],
    favourites: [],

    currentSort: 'newest',
    loading: false,

    filters: {
        listingType: '',
        location: '',
        houseType: ''
    },

    marketplaceCategory: 'All',
    marketplaceSearch: ''
};

// =====================================================
// 3. FAVOURITES STORAGE
// =====================================================

const FAVOURITES_KEY = 'trovia_favourites';

function loadFavourites() {
    try {
        const newSaved = localStorage.getItem(
            FAVOURITES_KEY
        );

        const oldSaved = localStorage.getItem(
            'prime_cribs_favourites'
        );

        const saved = JSON.parse(
            newSaved || oldSaved || '[]'
        );

        state.favourites = Array.isArray(saved)
            ? [...new Set(saved.map(String))]
            : [];

        localStorage.setItem(
            FAVOURITES_KEY,
            JSON.stringify(state.favourites)
        );

    } catch (error) {
        console.error(
            'TROVIA: Unable to load favourites:',
            error
        );

        state.favourites = [];
    }
}

function saveFavourites() {
    try {
        localStorage.setItem(
            FAVOURITES_KEY,
            JSON.stringify(state.favourites)
        );

        return true;

    } catch (error) {
        console.error(
            'TROVIA: Unable to save favourites:',
            error
        );

        return false;
    }
}

loadFavourites();

// =====================================================
// 4. PAGE ELEMENTS
// =====================================================

function getElements() {
    return {
        listingType: document.getElementById('listingType'),

        location: document.getElementById('location'),

        houseType: document.getElementById('houseType'),

        propertyGrid: document.getElementById('property-grid'),

        propertySection: document.getElementById('properties'),

        favouritesGrid: document.getElementById('favourites-grid'),

        sortSelect: document.getElementById('sort-select'),

        searchButton: document.getElementById('searchHouses'),

        marketplaceGrid: document.getElementById('marketplace-grid'),

        marketplaceSubtitle: document.getElementById('marketplace-subtitle'),

        plugSearch: document.getElementById('plug-search'),

        plugSearchBtn: document.getElementById('plug-search-btn')
    };
}

// =====================================================
// 5. INITIALIZE APPLICATION
// =====================================================

function initializeTrovia() {
    if (window.__troviaHomepageInitialized) {
        return;
    }

    window.__troviaHomepageInitialized = true;

    console.log('TROVIA homepage initialized.');

    setupSearchListeners();

    setupMarketplaceListeners();

    fetchApprovedProperties();
}

if (document.readyState === 'loading') {
    document.addEventListener(
        'DOMContentLoaded',
        initializeTrovia,
        { once: true }
    );
} else {
    initializeTrovia();
}

// =====================================================
// 6. PROPERTY SEARCH LISTENERS
// =====================================================

function setupSearchListeners() {
    const el = getElements();

    if (el.searchButton) {
        el.searchButton.addEventListener(
            'click',
            searchHouses
        );
    }

    if (el.listingType) {
        el.listingType.addEventListener(
            'change',
            function () {
                state.filters.listingType =
                    el.listingType.value;

                state.marketplaceSearch = '';

                applyFiltersAndSort();
            }
        );
    }

    if (el.location) {
        el.location.addEventListener(
            'keydown',
            function (event) {
                if (event.key === 'Enter') {
                    event.preventDefault();

                    searchHouses();
                }
            }
        );
    }

    if (el.houseType) {
        el.houseType.addEventListener(
            'change',
            function () {
                state.filters.houseType =
                    el.houseType.value;

                state.marketplaceSearch = '';

                applyFiltersAndSort();
            }
        );
    }

    if (el.sortSelect) {
        el.sortSelect.addEventListener(
            'change',
            function (event) {
                state.currentSort =
                    event.target.value || 'newest';

                applyFiltersAndSort();
            }
        );
    }
}

// =====================================================
// 7. MARKETPLACE LISTENERS
// =====================================================

function setupMarketplaceListeners() {
    const el = getElements();

    if (el.plugSearchBtn) {
        el.plugSearchBtn.addEventListener(
            'click',
            performMarketplaceSearch
        );
    }

    if (el.plugSearch) {
        el.plugSearch.addEventListener(
            'keydown',
            function (event) {
                if (event.key === 'Enter') {
                    event.preventDefault();

                    performMarketplaceSearch();
                }
            }
        );
    }

    document.querySelectorAll('.plug-category').forEach(
        function (button) {
            button.addEventListener(
                'click',
                function () {
                    const category =
                        button.dataset.category || 'All';

                    setMarketplaceCategory(category);

                    const elements = getElements();

                    if (
                        normalize(category) === 'property' &&
                        elements.propertySection
                    ) {
                        elements.propertySection.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start'
                        });

                        return;
                    }

                    if (elements.marketplaceGrid) {
                        elements.marketplaceGrid.scrollIntoView({
                            behavior: 'smooth',
                            block: 'start'
                        });
                    }
                }
            );
        }
    );
}

// =====================================================
// 8. MARKETPLACE CATEGORY NAVIGATION
// =====================================================

function setMarketplaceCategory(category) {
    state.marketplaceCategory = category;

    const el = getElements();

    const categoryNames = {
        'all':
            'Discover products, services, properties and opportunities.',

        'property':
            'Explore available rental and sale properties.',

        'buy sell':
            'Buy and sell new and pre-owned items on TROVIA.',

        'services':
            'Discover service providers and professionals.',

        'hire':
            'Explore equipment, tools and other items available for hire.',

        'taskers':
            'Connect with people ready to get tasks done.'
    };

    if (el.marketplaceSubtitle) {
        el.marketplaceSubtitle.textContent =
            categoryNames[normalize(category)] ||
            'Discover more opportunities on TROVIA.';
    }

    document.querySelectorAll('.plug-category').forEach(
        function (button) {
            const isActive =
                normalize(button.dataset.category) ===
                normalize(category);

            button.classList.toggle('active', isActive);

            button.setAttribute(
                'aria-pressed',
                String(isActive)
            );
        }
    );
}

// =====================================================
// 9. GENERAL MARKETPLACE SEARCH
// =====================================================

function performMarketplaceSearch() {
    const el = getElements();

    const query = el.plugSearch
        ? el.plugSearch.value.trim()
        : '';

    if (!query) {
        state.marketplaceSearch = '';

        applyFiltersAndSort();

        showToast('Enter something to search for.');

        return;
    }

    if (state.loading) {
        showToast('Please wait while listings load.');

        return;
    }

    state.marketplaceSearch = query;

    state.filters.listingType = '';
    state.filters.location = '';
    state.filters.houseType = '';

    if (el.listingType) el.listingType.value = '';

    if (el.location) el.location.value = '';

    if (el.houseType) el.houseType.value = '';

    applyFiltersAndSort();

    if (el.propertySection) {
        el.propertySection.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }

    const matchCount = state.filteredProperties.length;

    if (matchCount > 0) {
        showToast(
            matchCount + ' matching property listing(s) found.'
        );
    } else {
        showToast(
            'No matching properties found. Try another search.'
        );
    }
}

// =====================================================
// 10. FETCH APPROVED PROPERTIES FROM SUPABASE
// =====================================================

async function fetchApprovedProperties() {
    const el = getElements();

    if (!supabaseClient) {
        showMessage(
            'Database connection unavailable. Please refresh the page.'
        );

        return;
    }

    if (state.loading) {
        return;
    }

    state.loading = true;

    if (el.propertyGrid) {
        el.propertyGrid.innerHTML = `
            <div class="search-status">

                <h3>Loading available properties...</h3>

                <p>
                    Please wait while we load the latest approved listings.
                </p>

            </div>
        `;
    }

    try {
        /*
         * IMPORTANT:
         * The properties table uses is_approved.
         * Only records approved by the administrator
         * are requested for public display.
         */

        const { data, error } = await supabaseClient
            .from('properties')
            .select('*')
            .eq('is_approved', true)
            .order('created_at', { ascending: false });

        if (error) {
            throw error;
        }

        state.properties = Array.isArray(data)
            ? data.filter(function (property) {
                return property.is_approved === true;
            })
            : [];

        console.log(
            'TROVIA: Approved properties loaded:',
            state.properties.length
        );

        console.log(
            'TROVIA: Property records:',
            state.properties
        );

        state.loading = false;

        applyFiltersAndSort();

        renderFavouritesView();

    } catch (error) {
        state.loading = false;

        console.error(
            'TROVIA property loading error:',
            error
        );

        if (el.propertyGrid) {
            el.propertyGrid.innerHTML = `
                <div class="no-results-card">

                    <h3>Unable to load properties</h3>

                    <p>
                        ${escapeHTML(
                            error.message ||
                            'Please check your database connection and permissions.'
                        )}
                    </p>

                    <button
                        type="button"
                        onclick="fetchApprovedProperties()">

                        Try Again

                    </button>

                </div>
            `;
        }
    }
}

window.fetchApprovedProperties = fetchApprovedProperties;

// =====================================================
// 11. PROPERTY SEARCH
// =====================================================

function searchHouses() {
    const el = getElements();

    state.marketplaceSearch = '';

    state.filters.listingType =
        el.listingType
            ? el.listingType.value.trim()
            : '';

    state.filters.location =
        el.location
            ? el.location.value.trim()
            : '';

    state.filters.houseType =
        el.houseType
            ? el.houseType.value.trim()
            : '';

    if (state.loading) {
        showToast('Loading properties. Please wait.');

        return;
    }

    applyFiltersAndSort();

    if (el.propertySection) {
        el.propertySection.scrollIntoView({
            behavior: 'smooth',
            block: 'start'
        });
    }
}

window.searchHouses = searchHouses;

// =====================================================
// 12. NORMALIZE VALUES
// =====================================================

function normalize(value) {
    return String(value || '')
        .toLowerCase()
        .trim()
        .replace(/[_-]/g, ' ')
        .replace(/\s+/g, ' ');
}

function normalizeListingType(value) {
    const type = normalize(value);

    if (
        type === 'rent' ||
        type === 'for rent' ||
        type === 'rental'
    ) {
        return 'rent';
    }

    if (
        type === 'sale' ||
        type === 'for sale'
    ) {
        return 'sale';
    }

    return type;
}

// =====================================================
// 13. NORMALIZE PROPERTY TYPES
// =====================================================

function normalizeHouseType(value) {
    const type = normalize(value);

    const aliases = {
        'bedsitter': 'bedsitter',
        'bed sitter': 'bedsitter',
        'studio': 'studio',

        'one bedroom': 'one bedroom',
        '1 bedroom': 'one bedroom',

        'two bedroom': 'two bedroom',
        '2 bedroom': 'two bedroom',

        'three bedroom': 'three bedroom',
        '3 bedroom': 'three bedroom',

        'single room': 'single room',

        'shop': 'shop',
        'shops': 'shop',

        'office': 'office',
        'office space': 'office',

        'apartment': 'apartment',
        'apartments': 'apartment',

        'house': 'house',
        'houses': 'house',

        'commercial': 'commercial',
        'commercial property': 'commercial'
    };

    return aliases[type] || type;
}

// =====================================================
// 14. GET PROPERTY LISTING TYPE
// =====================================================

function getPropertyListingType(property) {
    const savedType = normalizeListingType(
        property.listing_type ||
        property.listed_type ||
        ''
    );

    if (
        savedType === 'rent' ||
        savedType === 'sale'
    ) {
        return savedType;
    }

    const salePrice =
        property.sale_price ?? property.sell_price;

    if (
        salePrice !== null &&
        salePrice !== undefined &&
        salePrice !== ''
    ) {
        return 'sale';
    }

    return 'rent';
}

// =====================================================
// 15. GET PROPERTY PRICE
// =====================================================

function getPropertyPrice(property) {
    const listingType =
        getPropertyListingType(property);

    const rawPrice = listingType === 'sale'
        ? (property.sale_price ?? property.sell_price)
        : property.rent;

    const price = Number(rawPrice);

    return Number.isFinite(price)
        ? price
        : 0;
}

// =====================================================
// 16. GET PROPERTY PHOTOS
// =====================================================

function getPropertyPhotos(property) {
    let photos = [];

    if (Array.isArray(property.photo_urls)) {
        photos = [...property.photo_urls];

    } else if (typeof property.photo_urls === 'string') {
        const savedPhotos = property.photo_urls.trim();

        if (savedPhotos) {
            try {
                const parsed = JSON.parse(savedPhotos);

                photos = Array.isArray(parsed)
                    ? parsed
                    : [parsed];

            } catch (error) {
                photos = savedPhotos.split(',');
            }
        }
    }

    if (property.photo_url) {
        photos.unshift(property.photo_url);
    }

    photos = [...new Set(
        photos
            .map(function (photo) {
                return String(photo || '').trim();
            })
            .filter(Boolean)
    )];

    return photos.map(function (photo) {
        if (/^https?:\/\//i.test(photo)) {
            return photo;
        }

        if (!supabaseClient) {
            return '';
        }

        const cleanPath = photo.replace(/^\/+/, '');

        const { data } = supabaseClient.storage
            .from(PROPERTY_STORAGE_BUCKET)
            .getPublicUrl(cleanPath);

        return data && data.publicUrl
            ? data.publicUrl
            : '';

    }).filter(Boolean);
}

// =====================================================
// 17. FILTER AND SORT PROPERTIES
// =====================================================

function applyFiltersAndSort() {
    const requestedListingType =
        normalizeListingType(state.filters.listingType);

    const requestedLocation =
        normalize(state.filters.location);

    const requestedHouseType =
        normalizeHouseType(state.filters.houseType);

    const generalQuery =
        normalize(state.marketplaceSearch);

    state.filteredProperties =
        state.properties.filter(function (property) {

            // Never display unapproved properties.

            if (property.is_approved !== true) {
                return false;
            }

            const propertyListingType =
                getPropertyListingType(property);

            const matchesListingType =
                !requestedListingType ||
                propertyListingType === requestedListingType;

            const propertyLocation =
                normalize(property.location);

            const matchesLocation =
                !requestedLocation ||
                propertyLocation.includes(requestedLocation);

            const propertyTypes = [
                property.house_type,
                property.property_category,
                property.type_of_house
            ].filter(Boolean);

            const matchesHouseType =
                !requestedHouseType ||
                propertyTypes.some(function (type) {
                    const normalizedType =
                        normalizeHouseType(type);

                    return (
                        normalizedType === requestedHouseType ||
                        normalizedType.includes(requestedHouseType) ||
                        requestedHouseType.includes(normalizedType)
                    );
                });

            const searchableText = normalize([
                property.title,
                property.location,
                property.house_type,
                property.property_category,
                property.description,
                property.listing_type
            ].join(' '));

            const matchesGeneralSearch =
                !generalQuery ||
                searchableText.includes(generalQuery);

            return (
                matchesListingType &&
                matchesLocation &&
                matchesHouseType &&
                matchesGeneralSearch
            );
        });

    // SORT RESULTS

    state.filteredProperties.sort(function (a, b) {
        const priceA = getPropertyPrice(a);
        const priceB = getPropertyPrice(b);

        if (
            state.currentSort === 'price-low' ||
            state.currentSort === 'lowest-price'
        ) {
            return priceA - priceB;
        }

        if (
            state.currentSort === 'price-high' ||
            state.currentSort === 'highest-price'
        ) {
            return priceB - priceA;
        }

        if (state.currentSort === 'newest') {
            return (
                new Date(b.created_at || 0) -
                new Date(a.created_at || 0)
            );
        }

        return 0;
    });

    renderProperties();
}

// =====================================================
// 18. WHATSAPP NUMBER FORMATTING
// =====================================================

function formatWhatsAppNumber(number) {
    let digits = String(number || '').replace(/\D/g, '');

    if (
        digits.startsWith('0') &&
        digits.length === 10
    ) {
        digits = '254' + digits.substring(1);

    } else if (
        (
            digits.startsWith('7') ||
            digits.startsWith('1')
        ) &&
        digits.length === 9
    ) {
        digits = '254' + digits;
    }

    return digits;
}

// =====================================================
// 19. PROPERTY CARD TEMPLATE
// =====================================================

function createPropertyCard(property) {
    const card = document.createElement('div');

    card.className = 'property';

    const propertyId = String(property.id);

    const isFavourite =
        state.favourites.includes(propertyId);

    const photos = getPropertyPhotos(property);

    const title = escapeHTML(
        property.title || 'Available Property'
    );

    const location = escapeHTML(
        property.location || 'Location not specified'
    );

    const houseType = escapeHTML(
        property.house_type ||
        property.property_category ||
        'Property'
    );

    const description = escapeHTML(
        property.description ||
        'Contact for more information.'
    );

    const listingType =
        getPropertyListingType(property);

    const price = getPropertyPrice(property);

    const priceLabel = price > 0
        ? 'KSh ' + price.toLocaleString('en-KE')
        : 'Contact for price';

    const priceSuffix =
        listingType === 'sale'
            ? ''
            : ' / month';

    const bedrooms = property.bedrooms;

    const bedroomDetails =
        bedrooms !== null &&
        bedrooms !== undefined &&
        bedrooms !== ''
            ? `<p>🛏️ ${escapeHTML(bedrooms)} Bedrooms</p>`
            : '';

    const whatsapp = formatWhatsAppNumber(
        property.whatsapp_number
    );

    const photoGallery = photos.length > 0
        ? `
            <div class="prime-photo-gallery" style="width:100%;">

                <img
                    src="${escapeHTML(photos[0])}"
                    alt="${title}"
                    loading="lazy"
                    style="width:100%;height:210px;object-fit:cover;"
                    onerror="this.style.display='none';"
                >

                ${
                    photos.length > 1
                        ? `
                            <div style="display:flex;gap:5px;overflow-x:auto;padding:5px;">

                                ${photos.slice(1).map(function (photo) {
                                    return `
                                        <img
                                            src="${escapeHTML(photo)}"
                                            alt="${title}"
                                            loading="lazy"
                                            style="width:75px;height:60px;object-fit:cover;border-radius:5px;flex-shrink:0;"
                                            onerror="this.style.display='none';"
                                        >
                                    `;
                                }).join('')}

                            </div>
                        `
                        : ''
                }

            </div>
        `
        : `
            <div style="height:210px;background:#FFF0E8;display:flex;align-items:center;justify-content:center;color:#E45726;">

                <div style="text-align:center;">

                    <div style="font-size:40px;">🏠</div>

                    <p>Photos unavailable</p>

                </div>

            </div>
        `;

    card.innerHTML = `
        ${photoGallery}

        <div class="property-info">

            <span class="property-tag">
                ${listingType === 'sale' ? 'FOR SALE' : 'FOR RENT'}
            </span>

            <button
                type="button"
                class="favourite-toggle"
                data-property-id="${escapeHTML(propertyId)}"
                aria-label="${isFavourite ? 'Remove from' : 'Add to'} favourites"
                aria-pressed="${isFavourite}"
                style="float:right;border:none;background:transparent;font-size:21px;cursor:pointer;">

                ${isFavourite ? '❤️' : '🤍'}

            </button>

            <h3>${title}</h3>

            <p>📍 ${location}</p>

            <p class="price">
                ${priceLabel}${priceSuffix}
            </p>

            <p>🏠 ${houseType}</p>

            ${bedroomDetails}

            <p>${description}</p>

            ${
                whatsapp
                    ? `
                        <a
                            href="https://wa.me/${escapeHTML(whatsapp)}"
                            target="_blank"
                            rel="noopener noreferrer"
                            class="whatsapp-btn">

                            Contact Landlord on WhatsApp

                        </a>
                    `
                    : ''
            }

        </div>
    `;

    const favouriteButton =
        card.querySelector('.favourite-toggle');

    if (favouriteButton) {
        favouriteButton.addEventListener(
            'click',
            function () {
                toggleFavourite(propertyId);
            }
        );
    }

    return card;
}

// =====================================================
// 20. DISPLAY PROPERTY LISTINGS
// =====================================================

function renderProperties() {
    const el = getElements();

    if (!el.propertyGrid) {
        return;
    }

    el.propertyGrid.innerHTML = '';

    if (state.filteredProperties.length === 0) {
        const isGeneralSearch =
            Boolean(state.marketplaceSearch);

        el.propertyGrid.innerHTML = `
            <div class="no-results-card">

                <h3>
                    ${isGeneralSearch
                        ? 'No matching listings found'
                        : 'No properties found'}
                </h3>

                <p style="margin-top:10px;line-height:1.6;">
                    ${isGeneralSearch
                        ? 'Try another search term or explore our marketplace categories.'
                        : 'There are currently no approved properties matching your search. Try another location or property type.'}
                </p>

                <button
                    type="button"
                    onclick="resetSearch()">

                    Clear Search

                </button>

            </div>
        `;

        return;
    }

    state.filteredProperties.forEach(function (property) {
        el.propertyGrid.appendChild(
            createPropertyCard(property)
        );
    });
}

// =====================================================
// 21. RESET SEARCH
// =====================================================

function resetSearch() {
    const el = getElements();

    if (el.listingType) {
        el.listingType.value = '';
    }

    if (el.location) {
        el.location.value = '';
    }

    if (el.houseType) {
        el.houseType.value = '';
    }

    if (el.plugSearch) {
        el.plugSearch.value = '';
    }

    if (el.sortSelect) {
        el.sortSelect.value = 'newest';
    }

    state.filters.listingType = '';
    state.filters.location = '';
    state.filters.houseType = '';

    state.marketplaceSearch = '';

    state.currentSort = 'newest';

    if (state.loading) {
        showToast('Loading properties. Please wait.');

        return;
    }

    applyFiltersAndSort();
}

window.resetSearch = resetSearch;

// =====================================================
// 22. FAVOURITES
// =====================================================

function toggleFavourite(propertyId) {
    propertyId = String(propertyId);

    const index =
        state.favourites.indexOf(propertyId);

    if (index === -1) {
        state.favourites.push(propertyId);

        showToast('Added to favourites!');

    } else {
        state.favourites.splice(index, 1);

        showToast('Removed from favourites.');
    }

    const saved = saveFavourites();

    if (!saved) {
        showToast(
            'Unable to save favourites on this device.'
        );
    }

    renderProperties();

    renderFavouritesView();
}

window.toggleFavourite = toggleFavourite;

// =====================================================
// 23. DISPLAY FAVOURITES
// =====================================================

function renderFavouritesView() {
    const el = getElements();

    if (!el.favouritesGrid) {
        return;
    }

    el.favouritesGrid.innerHTML = '';

    const favouriteProperties =
        state.properties.filter(function (property) {
            return (
                property.is_approved === true &&
                state.favourites.includes(String(property.id))
            );
        });

    if (favouriteProperties.length === 0) {
        el.favouritesGrid.innerHTML = `
            <p>You have not saved any properties yet.</p>
        `;

        return;
    }

    favouriteProperties.forEach(function (property) {
        const card = document.createElement('div');

        card.className = 'property';

        const photos = getPropertyPhotos(property);

        const photoHTML = photos.length > 0
            ? `
                <img
                    src="${escapeHTML(photos[0])}"
                    alt="${escapeHTML(property.title || 'Property')}"
                    loading="lazy"
                    style="width:100%;height:160px;object-fit:cover;"
                    onerror="this.style.display='none';"
                >
            `
            : `
                <div style="height:160px;background:#FFF0E8;display:grid;place-items:center;">
                    <span style="font-size:35px;">🏠</span>
                </div>
            `;

        const price = getPropertyPrice(property);

        card.innerHTML = `
            ${photoHTML}

            <div class="property-info">

                <h3>${escapeHTML(property.title || 'Property')}</h3>

                <p>📍 ${escapeHTML(property.location || '')}</p>

                <p>
                    ${
                        price > 0
                            ? 'KSh ' + price.toLocaleString('en-KE')
                            : 'Contact for price'
                    }
                </p>

                <button
                    type="button"
                    class="remove-favourite"
                    style="border:0;background:transparent;font-weight:700;cursor:pointer;">

                    Remove Favourite ❤️

                </button>

            </div>
        `;

        const removeButton =
            card.querySelector('.remove-favourite');

        removeButton.addEventListener(
            'click',
            function () {
                toggleFavourite(property.id);
            }
        );

        el.favouritesGrid.appendChild(card);
    });
}

// =====================================================
// 24. TOAST NOTIFICATIONS
// =====================================================

function showToast(message) {
    let toast = document.getElementById('trovia-toast');

    if (!toast) {
        toast = document.createElement('div');

        toast.id = 'trovia-toast';

        toast.style.cssText = `
            position:fixed;
            bottom:25px;
            left:50%;
            transform:translateX(-50%);
            background:#292B29;
            color:#ffffff;
            padding:14px 22px;
            border-radius:10px;
            z-index:9999;
            font-size:14px;
            box-shadow:0 5px 20px rgba(0,0,0,0.14);
            max-width:90%;
            text-align:center;
            font-family:inherit;
        `;

        document.body.appendChild(toast);
    }

    toast.textContent = message;

    toast.style.display = 'block';

    if (toast.hideTimer) {
        clearTimeout(toast.hideTimer);
    }

    toast.hideTimer = setTimeout(function () {
        toast.style.display = 'none';
    }, 2800);
}

// =====================================================
// 25. GENERAL MESSAGE
// =====================================================

function showMessage(message) {
    const el = getElements();

    if (el.propertyGrid) {
        el.propertyGrid.innerHTML = `
            <div class="no-results-card">

                <p>${escapeHTML(message)}</p>

            </div>
        `;
    }
}

// =====================================================
// 26. HTML SECURITY
// =====================================================

function escapeHTML(value) {
    return String(value ?? '').replace(
        /[&<>"']/g,
        function (character) {
            return ({
                '&': '&amp;',
                '<': '&lt;',
                '>': '&gt;',
                '"': '&quot;',
                "'": '&#39;'
            })[character];
        }
    );
}

// =====================================================
// 27. APPLICATION READY
// =====================================================

console.log('TROVIA application script loaded.');
