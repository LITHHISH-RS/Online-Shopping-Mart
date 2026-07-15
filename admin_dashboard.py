import streamlit as st
import pandas as pd
from pymongo import MongoClient
import plotly.express as px
from datetime import datetime
import os
from dotenv import load_dotenv

# Page configuration
st.set_page_config(
    page_title="Pickle Mart | Admin Dashboard",
    page_icon="🥒",
    layout="wide",
    initial_sidebar_state="expanded"
)

# Custom CSS for Premium Design
st.markdown("""
    <style>
    .main {
        background-color: #0f172a;
        color: #f8fafc;
    }
    .stMetric {
        background: rgba(30, 41, 59, 0.7);
        padding: 20px;
        border-radius: 15px;
        border: 1px solid rgba(255, 255, 255, 0.1);
        box-shadow: 0 4px 6px -1px rgba(0, 0, 0, 0.1);
    }
    .stDataFrame {
        border-radius: 10px;
        overflow: hidden;
    }
    h1, h2, h3 {
        color: #38bdf8 !important;
        font-family: 'Inter', sans-serif;
    }
    .sidebar .sidebar-content {
        background-color: #1e293b;
    }
    </style>
    """, unsafe_allow_html=True)

# Load environment variables
load_dotenv(dotenv_path="backend/.env")
MONGODB_URI = os.getenv("MONGODB_URI", "mongodb+srv://lithhishrs24aid_db_user:R.S.Lithhish2006@pickle.hfnid3m.mongodb.net/?appName=pickle")

@st.cache_resource
def get_db_connection():
    try:
        client = MongoClient(MONGODB_URI)
        # The database name seems to be 'pickle' based on the connection string
        db = client['pickle']
        return db
    except Exception as e:
        st.error(f"Failed to connect to MongoDB: {e}")
        return None

def fetch_data():
    db = get_db_connection()
    if db is None:
        return None, None
    
    users = list(db.users.find())
    orders = list(db.orders.find())
    
    # Convert to DataFrames
    df_users = pd.DataFrame(users)
    df_orders = pd.DataFrame(orders)
    
    # Basic cleaning
    if not df_users.empty:
        df_users['_id'] = df_users['_id'].astype(str)
        if 'password' in df_users.columns:
            df_users = df_users.drop(columns=['password'])
    
    if not df_orders.empty:
        df_orders['_id'] = df_orders['_id'].astype(str)
        if 'userId' in df_orders.columns:
            df_orders['userId'] = df_orders['userId'].astype(str)
        # Ensure createdAt is datetime
        if 'createdAt' in df_orders.columns:
            df_orders['createdAt'] = pd.to_datetime(df_orders['createdAt'])
            
    return df_users, df_orders

# Sidebar
st.sidebar.image("https://cdn-icons-png.flaticon.com/512/2331/2331966.png", width=100)
st.sidebar.title("Pickle Mart Admin")
st.sidebar.markdown("---")
menu = st.sidebar.radio("Navigation", ["Overview", "User Management", "Order Details", "Sales Analytics"])

# Main Title
st.title("📊 Online Pickle Mart Dashboard")
st.markdown("Real-time monitoring of users and orders")

# Fetch data
df_users, df_orders = fetch_data()

if df_users is None or df_orders is None:
    st.stop()

if menu == "Overview":
    # Metrics Row
    m1, m2, m3, m4 = st.columns(4)
    
    total_users = len(df_users)
    total_orders = len(df_orders)
    total_revenue = df_orders['total'].sum() if not df_orders.empty else 0
    avg_order_val = total_revenue / total_orders if total_orders > 0 else 0
    
    m1.metric("Total Customers", total_users, delta="+2" if total_users > 0 else 0)
    m2.metric("Total Orders", total_orders, delta="+1" if total_orders > 0 else 0)
    m3.metric("Total Revenue", f"${total_revenue:,.2f}")
    m4.metric("Avg. Order Value", f"${avg_order_val:,.2f}")
    
    st.markdown("---")
    
    col_a, col_b = st.columns(2)
    
    with col_a:
        st.subheader("📦 Order Status Distribution")
        if not df_orders.empty:
            status_counts = df_orders['status'].value_counts().reset_index()
            status_counts.columns = ['Status', 'Count']
            fig = px.pie(status_counts, values='Count', names='Status', 
                         color_discrete_sequence=px.colors.sequential.Tealgrn)
            fig.update_layout(paper_bgcolor='rgba(0,0,0,0)', plot_bgcolor='rgba(0,0,0,0)', font_color="white")
            st.plotly_chart(fig, use_container_width=True)
        else:
            st.info("No order data available yet.")
            
    with col_b:
        st.subheader("📅 Recent Sales Trend")
        if not df_orders.empty and 'createdAt' in df_orders.columns:
            # Group by date
            sales_trend = df_orders.copy()
            sales_trend['date'] = sales_trend['createdAt'].dt.date
            sales_by_date = sales_trend.groupby('date')['total'].sum().reset_index()
            fig = px.line(sales_by_date, x='date', y='total', markers=True,
                          labels={'total': 'Revenue ($)', 'date': 'Date'})
            fig.update_layout(paper_bgcolor='rgba(0,0,0,0)', plot_bgcolor='rgba(0,0,0,0)', font_color="white")
            st.plotly_chart(fig, use_container_width=True)
        else:
            st.info("No trend data available.")

elif menu == "User Management":
    st.subheader("👥 Registered Users")
    if not df_users.empty:
        st.dataframe(df_users, use_container_width=True)
    else:
        st.warning("No users registered yet.")

elif menu == "Order Details":
    st.subheader("📜 Order History")
    if not df_orders.empty:
        st.dataframe(df_orders, use_container_width=True)
        
        # Detail search
        st.markdown("---")
        order_id = st.selectbox("View Items for Order ID", df_orders['_id'].tolist())
        selected_order = df_orders[df_orders['_id'] == order_id].iloc[0]
        st.write(f"**Customer:** {selected_order['customerName']}")
        st.write(f"**Items Ordered:**")
        items_df = pd.DataFrame(selected_order['items'])
        st.table(items_df)
    else:
        st.warning("No orders placed yet.")

elif menu == "Sales Analytics":
    st.subheader("📈 Deep Dive Analytics")
    if not df_orders.empty:
        # Revenue by Payment Method
        pay_counts = df_orders.groupby('paymentMethod')['total'].sum().reset_index()
        fig_pay = px.bar(pay_counts, x='paymentMethod', y='total', color='paymentMethod',
                        title="Revenue by Payment Method")
        st.plotly_chart(fig_pay, use_container_width=True)
        
        # Top Items (Flatten items list)
        all_items = []
        for items_list in df_orders['items']:
            all_items.extend(items_list)
        
        df_items = pd.DataFrame(all_items)
        if not df_items.empty:
            top_items = df_items['name'].value_counts().reset_index().head(10)
            top_items.columns = ['Product Name', 'Quantity Sold']
            fig_items = px.bar(top_items, x='Quantity Sold', y='Product Name', orientation='h',
                              title="Top 10 Products by Sales Volume",
                              color_discrete_sequence=['#38bdf8'])
            st.plotly_chart(fig_items, use_container_width=True)
    else:
        st.info("Insufficient data for analytics.")

# Footer
st.sidebar.markdown("---")
st.sidebar.write("Logged in as: **Admin**")
if st.sidebar.button("Refresh Data"):
    st.cache_resource.clear()
    st.rerun()
