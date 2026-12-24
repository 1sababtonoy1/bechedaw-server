// Demo content: people without a password, listings, and an order history that
// gives the dashboards something to show. daysAgo is relative to the seed run.
export const people = [
  {
    key: 'rumana',
    name: 'Rumana Akter',
    role: 'seller',
    sellerStatus: 'approved',
    phone: '01700000011',
    address: 'Agrabad, Chattogram',
    businessName: 'Ghor Bodol',
    businessDescription: 'Furniture and home appliances from families changing houses.',
  },
  {
    key: 'shafiq',
    name: 'Shafiqul Alam',
    role: 'seller',
    sellerStatus: 'approved',
    phone: '01700000012',
    address: 'Zindabazar, Sylhet',
    businessName: 'Shafiq Cycle and More',
    businessDescription: 'Bicycles, motorbikes and everyday wear at fair prices.',
  },
  {
    key: 'jahid',
    name: 'Jahid Hasan',
    role: 'seller',
    sellerStatus: 'pending',
    phone: '01700000013',
    address: 'Shaheb Bazar, Rajshahi',
  },
  { key: 'imran', name: 'Imran Hossain', role: 'user', address: 'Uttara Sector 7, Dhaka' },
  { key: 'sadia', name: 'Sadia Rahman', role: 'user', address: 'Khulshi, Chattogram' },
  { key: 'arif', name: 'Arif Mahmud', role: 'user', address: 'Boyra, Khulna' },
];

export const applications = [
  { user: 'seller', status: 'approved', daysAgo: 300 },
  { user: 'rumana', status: 'approved', daysAgo: 240 },
  { user: 'shafiq', status: 'approved', daysAgo: 150 },
  {
    user: 'arif',
    status: 'rejected',
    daysAgo: 70,
    businessName: 'Arif Traders',
    businessDescription: 'General items of many kinds, bought and sold in Khulna.',
    rejectionReason: 'The document photo is too blurry to read.',
  },
  {
    user: 'jahid',
    status: 'pending',
    daysAgo: 2,
    businessName: 'Jahid Book Corner',
    businessDescription: 'University textbooks and novels collected from students in Rajshahi.',
  },
];

const item = (key, seller, category, photo, title, price, condition, location, daysAgo, description, extra = {}) => ({
  key,
  seller,
  category,
  photo,
  title,
  price,
  condition,
  location,
  daysAgo,
  description,
  status: 'active',
  views: 0,
  isFeatured: false,
  ...extra,
});

const featured = { isFeatured: true };
const sold = { status: 'sold' };

export const listings = [
  // Electronics
  item('iphone-x', 'seller', 'Electronics', '1510557880182-3d4d3cba35a5', 'iPhone X 64GB, silver', 24500, 'used', 'Dhanmondi, Dhaka', 6, 'Battery health 81 percent. Face ID and both cameras work. Two light scratches on the frame, screen is clean. Comes with a case and cable.', { ...featured, views: 312 }),
  item('iphone-11-pro', 'seller', 'Electronics', '1592750475338-74b7b21085ab', 'iPhone 11 Pro 256GB, space grey', 52000, 'like-new', 'Gulshan, Dhaka', 11, 'Used for eight months with a screen protector from day one. Battery health 92 percent. Original box and charger included.', { ...featured, views: 268 }),
  item('iphone-xr', 'seller', 'Electronics', '1511707171634-5f897ff02aa9', 'iPhone XR 128GB, blue', 28900, 'refurbished', 'Mirpur 10, Dhaka', 19, 'New battery and new screen fitted at a service centre in July. The receipt is included. Body has normal marks near the charging port.', { views: 191 }),
  item('laptop', 'seller', 'Electronics', '1496181133206-80ce9b88a853', '14 inch laptop, Core i5, 8GB RAM', 38500, 'used', 'Farmgate, Dhaka', 25, 'Good for study and office work. 256GB SSD, battery lasts about three hours. The left hinge is slightly loose.', { views: 154 }),
  item('macbook', 'seller', 'Electronics', '1517336714731-489689fd1ca8', 'MacBook Pro 13 inch, 2019', 78000, 'used', 'Banani, Dhaka', 3, 'Core i5, 16GB RAM, 512GB SSD. 340 battery cycles. The keyboard was replaced last year and works well.', { ...featured, views: 405 }),
  item('polaroid', 'seller', 'Electronics', '1526170375885-4d8ecf77b99f', 'Polaroid instant camera', 9500, 'like-new', 'Lalmatia, Dhaka', 14, 'Shot two packs of film and then it stayed on a shelf. Flash and timer work. Strap and manual included, no film.', { views: 87 }),
  item('headphones', 'seller', 'Electronics', '1505740420928-5e560c06d30e', 'Wireless over-ear headphones', 6200, 'used', 'Bashundhara, Dhaka', 8, 'Around 18 hours of playback per charge. Ear cushions were changed in May. Comes with a charging cable.', { views: 143 }),
  item('smartwatch', 'seller', 'Electronics', '1523275335684-37898b6baf30', 'White smartwatch with two straps', 4800, 'like-new', 'Uttara, Dhaka', 21, 'Tracks steps, sleep and heart rate. Worn for a month before I went back to a normal watch. No scratches.', { views: 66 }),
  item('ipad', 'seller', 'Electronics', '1544244015-0df4b3ffc6b0', 'iPad Pro 11 inch with pencil', 64000, 'used', 'Mohammadpur, Dhaka', 16, 'Used for drawing. 128GB, Wi-Fi model. Screen is perfect, back has faint marks. The pencil has a new tip.', { ...featured, views: 229 }),
  item('playstation', 'shafiq', 'Electronics', '1606144042614-b2417e99c4e3', 'PlayStation 5 with one controller', 49500, 'used', 'Zindabazar, Sylhet', 5, 'Disc edition, runs quietly. One controller, HDMI and power cable included. Selling because I have no time to play.', { ...featured, views: 356 }),
  item('camera', 'seller', 'Electronics', '1516035069371-29a1b244cc32', 'Sony camera with three lenses', 89000, 'used', 'Dhanmondi, Dhaka', 120, 'Shutter count about 21,000. Lenses are free of fungus. Bag and two batteries included.', { ...sold, views: 298 }),
  item('tv', 'rumana', 'Electronics', '1593359677879-a4bb92f829d1', '43 inch smart TV', 27500, 'used', 'Halishahar, Chattogram', 200, 'Bought in 2022. All ports work. Remote and wall mount included.', { ...sold, views: 176 }),
  item('keyboard', 'seller', 'Electronics', '1587829741301-dc798b83add3', 'Slim wireless keyboard', 3900, 'like-new', 'Mirpur 2, Dhaka', 1, 'Quiet keys, charges by cable, pairs quickly. Selling because I moved to a mechanical keyboard.', { status: 'pending' }),

  // Furniture
  item('sofa', 'rumana', 'Furniture', '1555041469-a586c61ea9bc', 'Green three-seat velvet sofa', 32000, 'used', 'Khulshi, Chattogram', 9, 'Two years old, from a home without pets. Cushions are firm and the covers were cleaned last month. Needs two people to carry.', { ...featured, views: 287 }),
  item('chair', 'rumana', 'Furniture', '1567538096630-e0c55bd6374c', 'Cream button-back chair', 8500, 'like-new', 'Agrabad, Chattogram', 13, 'Stood in a guest room and was hardly used. Solid wooden legs, no stains.', { views: 94 }),
  item('desk', 'seller', 'Furniture', '1518455027359-f3f8164ba6bd', 'White desk with trestle legs', 7200, 'used', 'Uttara, Dhaka', 18, 'Width 140 cm, takes a monitor and a laptop with room to write. Comes apart for transport. The chair is not included.', { views: 132 }),
  item('bed', 'rumana', 'Furniture', '1505693416388-ac5ce068fe85', 'Queen bed with padded headboard', 41000, 'used', 'Nasirabad, Chattogram', 28, 'Bed frame and bench, without the mattress. Three years old and sturdy, no squeaks.', { views: 118 }),
  item('office-chair', 'rumana', 'Furniture', '1580480055273-228ff5388ef8', 'Beige swivel office chair', 5400, 'used', 'GEC Circle, Chattogram', 33, 'Height adjusts smoothly. The fabric has one small mark at the back. Wheels were replaced this year.', { views: 73 }),
  item('lamp', 'rumana', 'Furniture', '1507473885765-e6ed057f782c', 'Grey metal floor lamp', 2600, 'like-new', 'Agrabad, Chattogram', 22, 'Adjustable head, takes a normal screw bulb. No dents.', { views: 58 }),
  item('dining', 'rumana', 'Furniture', '1617806118233-18e1de247200', 'Dining table with six green chairs', 46000, 'used', 'Khulshi, Chattogram', 95, 'Seats six comfortably. Table top has light marks you only see up close.', { ...sold, views: 214 }),
  item('bookcase', 'rumana', 'Furniture', '1594620302200-9a762244a156', 'Tall wooden bookcase', 14500, 'used', 'Panchlaish, Chattogram', 60, 'Solid shelves that do not bend. Holds about 200 books.', { ...sold, views: 121 }),

  // Vehicles
  item('city-bike', 'shafiq', 'Vehicles', '1485965120184-e220f721d03e', 'Single-speed city bicycle', 16500, 'used', 'Amberkhana, Sylhet', 7, 'Light steel frame, new brake pads and tubes. Suits riders between 165 and 180 cm.', { ...featured, views: 203 }),
  item('road-bike', 'shafiq', 'Vehicles', '1532298229144-0ec0c57515c7', 'Black road bike, 21 speed', 42000, 'like-new', 'Zindabazar, Sylhet', 15, 'About 300 km ridden. Gears were tuned this month. Pedals and bottle cage included.', { views: 167 }),
  item('motorbike', 'shafiq', 'Vehicles', '1591637333184-19aa84b3e01f', 'Black naked sports motorbike', 385000, 'used', 'Subid Bazar, Sylhet', 20, '14,000 km, one owner. Serviced every 3,000 km. Papers and tax token are up to date and transfer is possible at once.', { views: 341 }),
  item('red-motorbike', 'shafiq', 'Vehicles', '1568772585407-9361f9bf3a87', 'Red sports motorbike with fairing', 640000, 'used', 'Sylhet Sadar, Sylhet', 2, 'Rode mostly on weekends. New rear tyre. Registration papers are complete.', { status: 'pending' }),

  // Books
  item('milk-and-honey', 'seller', 'Books', '1544947950-fa07a98d237f', 'Milk and Honey by Rupi Kaur', 350, 'like-new', 'Nilkhet, Dhaka', 10, 'Paperback, read once. No notes or folded pages.', { views: 77 }),
  item('novel-set', 'seller', 'Books', '1495446815901-a7297e633e8d', 'Set of 15 hardcover novels', 3200, 'used', 'Nilkhet, Dhaka', 24, 'Mixed classics and crime. Covers show their age, all pages are present.', { views: 109 }),
  item('textbooks', 'seller', 'Books', '1497633762265-9d179a990aa6', 'University textbooks, first year', 2400, 'used', 'Shahbagh, Dhaka', 31, 'Nine books for science students. Some pencil notes, which help more than they hurt.', { views: 138 }),
  item('photo-book', 'seller', 'Books', '1543002588-bfa74002ed7e', 'Illustrated travel journal', 650, 'used', 'Banglamotor, Dhaka', 45, 'Thick paper and full-page photos. The spine is slightly loose.', { ...sold, views: 52 }),

  // Fashion
  item('sneakers', 'shafiq', 'Fashion', '1542291026-7eec264c27ff', 'Red running shoes, size 42', 4200, 'like-new', 'Zindabazar, Sylhet', 4, 'Worn on a treadmill for two weeks. Too small for me. Soles are nearly new.', { ...featured, views: 246 }),
  item('denim-shorts', 'shafiq', 'Fashion', '1576995853123-5a10305d93c0', 'Bundle of five denim shorts', 1800, 'used', 'Amberkhana, Sylhet', 17, 'Waist 30 to 32. Washed and ironed. One pair has a repaired pocket.', { views: 41 }),
  item('handbag', 'rumana', 'Fashion', '1584917865442-de89df76afd3', 'Red leather handbag', 7800, 'like-new', 'GEC Circle, Chattogram', 12, 'Carried to three weddings. Clasp and lining are perfect. Dust bag included.', { views: 162 }),
  item('backpack', 'shafiq', 'Fashion', '1553062407-98eeb64c6a62', 'Navy laptop backpack', 1900, 'used', 'Sylhet Sadar, Sylhet', 23, 'Fits a 15 inch laptop. Zips run smoothly. A little fading on the straps.', { views: 85 }),
  item('leather-jacket', 'seller', 'Fashion', '1551028719-00167b16eac5', 'Black leather biker jacket, medium', 9200, 'used', 'Bashundhara, Dhaka', 27, 'Real leather, soft from use. All zips work. Good for winter rides.', { views: 97 }),
  item('watch', 'seller', 'Fashion', '1524592094714-0f0654e20314', 'Minimal wristwatch, brown strap', 3500, 'like-new', 'Gulshan, Dhaka', 80, 'New battery. Slim case, sits flat on the wrist.', { ...sold, views: 133 }),
  item('sunglasses', 'shafiq', 'Fashion', '1572635196237-14b3f281503f', 'Classic black sunglasses', 1500, 'used', 'Zindabazar, Sylhet', 40, 'Lenses have no scratches. Case included.', { ...sold, views: 64 }),

  // Home Appliances
  item('fridge', 'rumana', 'Home Appliances', '1571175443880-49e1d25b2bc5', 'Retro green fridge, 220 litre', 29500, 'used', 'Halishahar, Chattogram', 10, 'Cools fast and runs quietly. One shelf was replaced. Ground floor pickup.', { views: 188 }),
  item('oven', 'rumana', 'Home Appliances', '1574269909862-7e1d70bb8078', 'Electric toaster oven', 4600, 'used', 'Agrabad, Chattogram', 26, 'Good for baking and toast. The timer works and the tray is included. Glass was cleaned.', { views: 69 }),
  item('kettle', 'rumana', 'Home Appliances', '1594213114663-d94db9b17125', 'Old steel stovetop kettle', 850, 'used', 'Pahartali, Chattogram', 36, 'Belonged to my grandmother. Two litres, no leaks, plenty of character.', { views: 45 }),
  item('desk-fan', 'seller', 'Home Appliances', '1618941716939-553df3c6c278', 'Small rechargeable desk fan', 1400, 'like-new', 'Mirpur 10, Dhaka', 5, 'Runs about five hours on battery, useful in load shedding. Charges by USB.', { views: 151 }),
  item('robot-vacuum', 'rumana', 'Home Appliances', '1558317374-067fb5f30001', 'Robot vacuum cleaner', 15500, 'refurbished', 'Khulshi, Chattogram', 29, 'New battery and brushes. Maps a room and returns to its dock. Works best on tiles and thin carpet.', { status: 'approved', views: 102 }),
  item('washing-machine', 'rumana', 'Home Appliances', '1626806787461-102c1bfaaea1', 'Front-load washing machine, 7 kg', 26500, 'used', 'Nasirabad, Chattogram', 50, 'All programmes work. The door seal was replaced this year.', { ...sold, views: 174 }),
  item('coffee', 'seller', 'Home Appliances', '1570222094114-d054a817e56b', 'Coffee grinder and drip maker', 11800, 'used', 'Banani, Dhaka', 3, 'Both machines were descaled and cleaned.', { status: 'rejected', rejectionReason: 'Say which of the machines in the photo are included.' }),
];

const address = (fullName, phone, street, city) => ({ fullName, phone, address: street, city, note: '' });
const addresses = {
  buyer: address('Farhana Islam', '01700000003', 'House 14, Road 27, Dhanmondi', 'Dhaka'),
  imran: address('Imran Hossain', '01700000021', 'House 8, Road 3, Sector 7, Uttara', 'Dhaka'),
  sadia: address('Sadia Rahman', '01700000022', 'Flat 5B, Zakir Hossain Road, Khulshi', 'Chattogram'),
  arif: address('Arif Mahmud', '01700000023', 'Boyra Main Road', 'Khulna'),
};

const order = (listing, buyer, daysAgo, status, review) => ({
  listing,
  buyer,
  daysAgo,
  status,
  review,
  shippingAddress: addresses[buyer],
});

export const orders = [
  order('tv', 'imran', 190, 'delivered', { rating: 5, comment: 'Picture is clear and the seller explained the wall mount to me on arrival.' }),
  order('camera', 'sadia', 112, 'delivered', { rating: 5, comment: 'Everything matched the description, down to the shutter count. Packed very well.' }),
  order('dining', 'sadia', 88, 'delivered', { rating: 4, comment: 'Solid table and honest photos. Delivery came a day later than planned.' }),
  order('watch', 'buyer', 74, 'delivered', { rating: 5, comment: 'Looks new and arrived in two days. I would buy from this seller again.' }),
  order('bookcase', 'arif', 52, 'refunded'),
  order('washing-machine', 'imran', 43, 'delivered', { rating: 4, comment: 'Runs well after a month of daily use. The door seal really is new.' }),
  order('photo-book', 'arif', 38, 'delivered', { rating: 3, comment: 'Lovely photos, but the spine was looser than I expected.' }),
  order('sunglasses', 'buyer', 4, 'delivered'),
];
