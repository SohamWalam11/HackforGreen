import pandas as pd
import numpy as np
from datetime import datetime, timedelta

def generate_market_data():
    rows = []
    base_price = 450

    for i in range(200):
        rows.append({
            "timestamp": datetime.now() + timedelta(seconds=i),
            "symbol": "SPY",
            "price": base_price + np.random.randn()*2,
            "volatility": 0.2 + np.random.randn()*0.01
        })

    return pd.DataFrame(rows)
