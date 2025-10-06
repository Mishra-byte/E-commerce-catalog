// catalog.js
// E-commerce catalog: nested document structure with Mongoose
// Run: node catalog.js

const mongoose = require('mongoose');

async function main() {
  await mongoose.connect('mongodb://127.0.0.1:27017/catalogDB', {
    useNewUrlParser: true,
    useUnifiedTopology: true,
  });
  console.log('MongoDB connected');

  /** -------------------------
   *  SCHEMAS (nested documents)
   *  ------------------------- */

  // Small reusable subdoc: Image
  const ImageSchema = new mongoose.Schema({
    url: { type: String, required: true },
    alt: { type: String },
    order: { type: Number, default: 0 },
  }, { _id: false });

  // Attributes (e.g., color, size) as key-value pairs
  const AttributeSchema = new mongoose.Schema({
    name: String,
    value: String
  }, { _id: false });

  // Price history subdocument (keeps last N changes)
  const PriceHistorySchema = new mongoose.Schema({
    price: Number,
    salePrice: Number,
    startAt: Date,
    endAt: Date,
    changedAt: { type: Date, default: Date.now }
  }, { _id: false });

  // Variant sub-document (nested inside Product)
  const VariantSchema = new mongoose.Schema({
    sku: { type: String, required: true, index: true }, // index for fast SKU lookup
    title: String,         // e.g., "Red / Large"
    attributes: [AttributeSchema],
    price: { type: Number, required: true },
    salePrice: Number,
    stock: { type: Number, default: 0 },
    weight: Number,        // grams
    images: [ImageSchema],
    createdAt: { type: Date, default: Date.now }
  }, { _id: false });

  // Review sub-document
  const ReviewSchema = new mongoose.Schema({
    userId: mongoose.Schema.Types.ObjectId, // reference if desired
    name: String,
    rating: { type: Number, min: 1, max: 5 },
    title: String,
    body: String,
    createdAt: { type: Date, default: Date.now },
    helpfulVotes: { type: Number, default: 0 }
  }, { _id: true });

  // Category can be nested (subcategories inside)
  const CategorySchema = new mongoose.Schema({
    name: { type: String, required: true },
    slug: { type: String, required: true, lowercase: true },
    description: String,
    parent: { type: mongoose.Schema.Types.ObjectId, ref: 'Category', default: null },
    // store path/es for fast filtering (denormalized)
    ancestors: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }],
    // simple nested subcategories - useful for small depth catalogs
    subcategories: [{
      name: String,
      slug: String,
      _id: false
    }]
  }, { timestamps: true });

  // Product schema
  const ProductSchema = new mongoose.Schema({
    name: { type: String, required: true },
    slug: { type: String, required: true, lowercase: true },
    description: String,
    shortDescription: String,
    brand: String,
    categories: [{ type: mongoose.Schema.Types.ObjectId, ref: 'Category' }], // references
    // nested specifications (map-like)
    specifications: [{ key: String, value: String }],
    // nested variants inside product doc
    variants: [VariantSchema],
    // images at product level (for listing)
    images: [ImageSchema],
    priceHistory: [PriceHistorySchema],
    // inventory summary (denormalized)
    totalStock: { type: Number, default: 0 },
    // tags for search/filter
    tags: [String],
    // reviews nested (small- to medium-scale). For huge volumes, use separate collection.
    reviews: [ReviewSchema],
    averageRating: { type: Number, default: 0 },
    reviewCount: { type: Number, default: 0 },
    metadata: {
      skuHint: String, // optional
      weight: Number,
      dimensions: {
        w: Number, h: Number, d: Number
      }
    },
    seo: {
      title: String,
      description: String,
      keywords: [String]
    },
    active: { type: Boolean, default: true },
    createdAt: { type: Date, default: Date.now },
    updatedAt: { type: Date, default: Date.now }
  }, { timestamps: true });

  // Indexes
  ProductSchema.index({ name: 'text', description: 'text', 'seo.title': 'text', tags: 1 });
  ProductSchema.index({ 'variants.sku': 1 }); // fast lookup by variant SKU
  ProductSchema.index({ categories: 1, active: 1 });
  ProductSchema.index({ averageRating: -1, reviewCount: -1 });

  /** -------------------------
   *  MODELS
   *  ------------------------- */
  const Category = mongoose.model('Category', CategorySchema);
  const Product = mongoose.model('Product', ProductSchema);

  /** -------------------------
   *  SAMPLE SEED DATA (idempotent-ish)
   *  ------------------------- */

  // helper: create category if not exists
  async function findOrCreateCategory(name, slug, parentId = null) {
    let cat = await Category.findOne({ slug });
    if (!cat) {
      cat = new Category({ name, slug, parent: parentId });
      if (parentId) cat.ancestors = [...(await Category.findById(parentId)).ancestors || [], parentId];
      await cat.save();
    }
    return cat;
  }

  // Seed small catalog if empty
  const existed = await Product.countDocuments();
  if (!existed) {
    console.log('Seeding sample data...');

    const electronics = await findOrCreateCategory('Electronics', 'electronics');
    const mobiles = await findOrCreateCategory('Mobiles', 'mobiles', electronics._id);
    const accessories = await findOrCreateCategory('Accessories', 'accessories', electronics._id);

    // Sample product with two variants
    const p = new Product({
      name: 'Stellar Phone X200',
      slug: 'stellar-phone-x200',
      description: 'Stellar Phone X200 with AMOLED display and quad cameras.',
      shortDescription: 'AMOLED display, long battery life.',
      brand: 'Stellar',
      categories: [electronics._id, mobiles._id],
      specifications: [
        { key: 'Display', value: '6.5" AMOLED' },
        { key: 'Battery', value: '4500 mAh' }
      ],
      variants: [
        {
          sku: 'SPX200-BLK-128',
          title: 'Black / 128GB',
          attributes: [{ name: 'color', value: 'black' }, { name: 'storage', value: '128GB' }],
          price: 24999,
          salePrice: 22999,
          stock: 34,
          images: [{ url: 'https://cdn.example.com/spx200-black-1.jpg', alt: 'Stellar X200 Black' }]
        },
        {
          sku: 'SPX200-BLU-256',
          title: 'Blue / 256GB',
          attributes: [{ name: 'color', value: 'blue' }, { name: 'storage', value: '256GB' }],
          price: 27999,
          stock: 12,
          images: [{ url: 'https://cdn.example.com/spx200-blue-1.jpg', alt: 'Stellar X200 Blue' }]
        }
      ],
      images: [{ url: 'https://cdn.example.com/spx200-list.jpg', alt: 'Stellar X200 list' }],
      tags: ['smartphone', '4g', 'amoled'],
      priceHistory: [{ price: 24999, salePrice: 22999, startAt: new Date() }],
      totalStock: 46,
      reviews: [
        { name: 'Arjun', rating: 5, title: 'Great phone', body: 'Bought this last month, excellent performance.' }
      ],
      averageRating: 5,
      reviewCount: 1,
      seo: { title: 'Stellar Phone X200 - Best Price', description: 'Buy Stellar X200 online' }
    });

    await p.save();
    console.log('Seeded product:', p.name);
  } else {
    console.log('Catalog already has products; skipping seeding.');
  }

  /** -------------------------
   *  COMMON OPERATIONS / EXAMPLES
   *  ------------------------- */

  // 1) Find product by variant SKU (fast with index)
  async function findBySKU(sku) {
    // projection to only return variant that matches using $elemMatch
    const doc = await Product.findOne({ 'variants.sku': sku }, { 'variants.$': 1, name: 1, slug: 1, totalStock: 1 });
    return doc;
  }

  // 2) Full-text search + filter by category, sort by relevance then price
  async function searchProducts({ q, categoryId, skip = 0, limit = 20, sortBy = 'relevance' }) {
    const filter = { active: true };
    if (categoryId) filter.categories = categoryId;

    // text score
    const projection = { score: { $meta: "textScore" }, name: 1, slug: 1, shortDescription: 1, price: 1, images: 1 };

    let cursor;
    if (q) {
      cursor = Product.find({ $text: { $search: q }, ...filter }, projection).sort({ score: { $meta: "textScore" } });
    } else {
      cursor = Product.find(filter, projection);
    }

    if (sortBy === 'priceAsc') cursor = cursor.sort({ 'variants.price': 1 });
    if (sortBy === 'priceDesc') cursor = cursor.sort({ 'variants.price': -1 });

    const results = await cursor.skip(skip).limit(limit).lean();
    return results;
  }

  // 3) Atomically reduce stock for a variant (decrement by N) — safe for concurrency
  async function decrementStock(sku, qty = 1) {
    // find product that has this SKU and variants.stock >= qty
    const res = await Product.findOneAndUpdate(
      { 'variants.sku': sku, 'variants.stock': { $gte: qty } },
      {
        // positional operator to decrement correct variant stock and also update totalStock
        $inc: { 'variants.$.stock': -qty, totalStock: -qty },
        $set: { updatedAt: new Date() }
      },
      { new: true }
    );
    return res;
  }

  // 4) Add a review and update averageRating / reviewCount (atomic-ish with aggregation)
  async function addReview(productId, review) {
    // push review and recompute aggregates in two steps to keep example clear
    const product = await Product.findByIdAndUpdate(productId, {
      $push: { reviews: review },
      $inc: { reviewCount: 1 },
      $set: { updatedAt: new Date() }
    }, { new: true });

    // recompute averageRating
    if (product) {
      const agg = await Product.aggregate([
        { $match: { _id: product._id } },
        { $unwind: '$reviews' },
        { $group: { _id: '$_id', avg: { $avg: '$reviews.rating' }, cnt: { $sum: 1 } } }
      ]);
      if (agg.length) {
        await Product.findByIdAndUpdate(product._id, { $set: { averageRating: agg[0].avg, reviewCount: agg[0].cnt } });
      }
    }
    return product;
  }

  // 5) Aggregation: price range counts per category (example)
  async function priceRangeByCategory(categoryId) {
    return Product.aggregate([
      { $match: { categories: mongoose.Types.ObjectId(categoryId), active: true } },
      { $unwind: '$variants' },
      {
        $group: {
          _id: null,
          minPrice: { $min: '$variants.price' },
          maxPrice: { $max: '$variants.price' },
          avgPrice: { $avg: '$variants.price' }
        }
      },
      { $project: { _id: 0, minPrice: 1, maxPrice: 1, avgPrice: 1 } }
    ]);
  }

  /** -------------------------
   *  DEMO: execute example operations
   *  ------------------------- */

  // find by sku demo
  const sample = await Product.findOne({});
  if (sample && sample.variants && sample.variants.length) {
    const sku = sample.variants[0].sku;
    console.log('Looking up SKU:', sku);
    const found = await findBySKU(sku);
    console.log('Found product (by SKU):', JSON.stringify(found, null, 2));

    // decrement stock demo
    const after = await decrementStock(sku, 1);
    console.log('After decrement stock for SKU', sku, '-> product totalStock:', after ? after.totalStock : 'not enough stock or SKU not found');

    // add review demo
    const rev = { name: 'Meera', rating: 4, title: 'Good value', body: 'Nice display and battery.' };
    const updated = await addReview(sample._id, rev);
    console.log('Added review; new reviewCount:', updated ? updated.reviewCount : 'n/a');

    // search sample
    const search = await searchProducts({ q: 'AMOLED' });
    console.log('Search results count:', search.length);

    // price range demo (use first category if exists)
    if (sample.categories && sample.categories.length) {
      const ranges = await priceRangeByCategory(sample.categories[0]);
      console.log('Price range for category:', ranges);
    }
  }

  // close connection
  await mongoose.disconnect();
  console.log('MongoDB disconnected');
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
