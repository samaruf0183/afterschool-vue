// app.js

// For local testing
const BACKEND_BASE_URL = 'http://localhost:3000';
// When you want to point to Render directly, change BACKEND_BASE_URL to:
// const BACKEND_BASE_URL = 'https://afterschool-express.onrender.com';

new Vue({
  el: '#app',
  data: {
    backendBaseUrl: BACKEND_BASE_URL,

    lessons: [],
    showCart: false,
    cartItems: [],

    sortAttribute: 'subject',
    sortOrder: 'asc',

    searchQuery: '',
    searchTimeoutId: null,

    order: {
      name: '',
      phone: ''
    },
    checkoutMessage: '',
    checkoutSuccess: false      // 👈 NEW: flag to show success screen
  },
  computed: {
    sortedLessons() {
      const lessonsCopy = this.lessons.slice();

      lessonsCopy.sort((a, b) => {
        let aVal, bVal;

        if (this.sortAttribute === 'space') {
          aVal = this.spacesLeft(a);
          bVal = this.spacesLeft(b);
        } else {
          aVal = a[this.sortAttribute];
          bVal = b[this.sortAttribute];
        }

        if (typeof aVal === 'string') {
          aVal = aVal.toLowerCase();
          bVal = bVal.toLowerCase();
        }

        if (aVal < bVal) return this.sortOrder === 'asc' ? -1 : 1;
        if (aVal > bVal) return this.sortOrder === 'asc' ? 1 : -1;
        return 0;
      });

      return lessonsCopy;
    },

    totalCartQuantity() {
      return this.cartItems.reduce((sum, item) => sum + item.quantity, 0);
    },

    cartTotal() {
      return this.cartItems.reduce(
        (sum, item) => sum + item.quantity * item.lesson.price,
        0
      );
    },

    isNameValid() {
      return /^[A-Za-z\s]+$/.test(this.order.name);
    },

    isPhoneValid() {
      return /^[0-9]+$/.test(this.order.phone);
    },

    canCheckout() {
      return (
        this.cartItems.length > 0 &&
        this.isNameValid &&
        this.isPhoneValid &&
        this.order.name.trim() !== '' &&
        this.order.phone.trim() !== ''
      );
    }
  },
  watch: {
    searchQuery() {
      if (this.searchTimeoutId) {
        clearTimeout(this.searchTimeoutId);
      }
      this.searchTimeoutId = setTimeout(() => {
        this.performSearch();
      }, 400);
    }
  },
  methods: {
    async loadLessons() {
      try {
        const res = await fetch(`${BACKEND_BASE_URL}/lessons`);
        const data = await res.json();
        this.lessons = data;
      } catch (err) {
        console.error('Failed to load lessons', err);
      }
    },

    async performSearch() {
      const q = this.searchQuery.trim();

      if (!q) {
        this.loadLessons();
        return;
      }

      try {
        const url = `${BACKEND_BASE_URL}/search?query=${encodeURIComponent(q)}`;
        const res = await fetch(url);
        const data = await res.json();
        this.lessons = data;
      } catch (err) {
        console.error('Search failed', err);
      }
    },

    spacesLeft(lesson) {
      const item = this.cartItems.find(
        (i) => i.lesson._id === lesson._id
      );
      const reserved = item ? item.quantity : 0;
      return lesson.space - reserved;
    },

    addToCart(lesson) {
      if (this.spacesLeft(lesson) <= 0) return;

      const existing = this.cartItems.find(
        (item) => item.lesson._id === lesson._id
      );

      if (existing) {
        existing.quantity += 1;
      } else {
        this.cartItems.push({
          lesson,
          quantity: 1
        });
      }
    },

    removeFromCart(lesson) {
      const index = this.cartItems.findIndex(
        (item) => item.lesson._id === lesson._id
      );
      if (index === -1) return;

      const item = this.cartItems[index];
      item.quantity -= 1;

      if (item.quantity <= 0) {
        this.cartItems.splice(index, 1);
      }
    },

    toggleCart() {
      this.showCart = !this.showCart;

      // If we are leaving the cart, reset success state + message
      if (!this.showCart) {
        this.checkoutSuccess = false;
        this.checkoutMessage = '';
      }
    },

    async checkout() {
      if (!this.canCheckout) return;

      this.checkoutMessage = '';
      this.checkoutSuccess = false;

      try {
        const items = this.cartItems.map((item) => ({
          lessonId: item.lesson._id,
          quantity: item.quantity
        }));

        // POST order
        const orderRes = await fetch(`${BACKEND_BASE_URL}/orders`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json'
          },
          body: JSON.stringify({
            name: this.order.name.trim(),
            phone: this.order.phone.trim(),
            items
          })
        });

        if (!orderRes.ok) {
          throw new Error('Order failed');
        }

        // PUT update spaces for each lesson
        for (const item of this.cartItems) {
          const lesson = item.lesson;
          const newSpace = this.spacesLeft(lesson);

          const putRes = await fetch(
            `${BACKEND_BASE_URL}/lessons/${lesson._id}`,
            {
              method: 'PUT',
              headers: {
                'Content-Type': 'application/json'
              },
              body: JSON.stringify({ space: newSpace })
            }
          );

          if (!putRes.ok) {
            console.warn(`Failed to update space for ${lesson._id}`);
          } else {
            lesson.space = newSpace;
          }
        }

        // Clear form + cart
        this.cartItems = [];
        this.order.name = '';
        this.order.phone = '';

        // Show success screen
        this.checkoutMessage = 'Your order has been submitted successfully!';
        this.checkoutSuccess = true;

      } catch (err) {
        console.error('Checkout error', err);
        this.checkoutMessage =
          'There was an error submitting your order. Please try again.';
        this.checkoutSuccess = false;
      }
    }
  },
  created() {
    this.loadLessons();
  }
});
