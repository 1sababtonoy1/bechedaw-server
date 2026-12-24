// Public demo accounts, listed in the README. Never reuse these passwords.
export const accounts = [
  {
    email: 'admin@bechedaw.example',
    password: 'Admin@Demo1',
    name: 'Nusrat Karim',
    role: 'admin',
  },
  {
    email: 'seller@bechedaw.example',
    password: 'Seller@Demo1',
    name: 'Tanvir Ahmed',
    role: 'seller',
    sellerStatus: 'approved',
    phone: '01700000002',
    address: 'Mirpur 10, Dhaka',
    businessName: 'Second Chapter Goods',
    businessDescription:
      'Phones, laptops and home furniture, checked and cleaned before they are listed.',
  },
  {
    email: 'buyer@bechedaw.example',
    password: 'Buyer@Demo1',
    name: 'Farhana Islam',
    role: 'user',
    phone: '01700000003',
    address: 'Dhanmondi 27, Dhaka',
  },
];

const photo = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=800&h=600&q=80`;

export const categories = [
  {
    name: 'Electronics',
    description: 'Phones, laptops, cameras and audio gear that still have years left in them.',
    image: photo('photo-1498049794561-7780e7231661'),
  },
  {
    name: 'Furniture',
    description: 'Beds, desks, sofas and shelves from homes that are moving or making room.',
    image: photo('photo-1555041469-a586c61ea9bc'),
  },
  {
    name: 'Vehicles',
    description: 'Motorbikes, bicycles and cars from owners in your area.',
    image: photo('photo-1558981806-ec527fa84c39'),
  },
  {
    name: 'Books',
    description: 'Textbooks, novels and exam guides ready for their next reader.',
    image: photo('photo-1512820790803-83ca734da794'),
  },
  {
    name: 'Fashion',
    description: 'Clothing, shoes, watches and bags worn lightly or never at all.',
    image: photo('photo-1445205170230-053b83016050'),
  },
  {
    name: 'Home Appliances',
    description: 'Fridges, washing machines, ovens and fans in working order.',
    image: photo('photo-1556911220-bff31c812dba'),
  },
];
