from app.models.order import Order
from tests.test_orders import _make_order


def _complete(db_session, order_id):
    db_session.get(Order, order_id).status = "completed"
    db_session.commit()


def test_feedback_with_valid_token(client, db_session):
    order_id, token = _make_order(client, db_session, "fb-ok")
    _complete(db_session, order_id)
    res = client.post(
        f"/api/orders/{order_id}/feedback",
        json={"rating": 5, "comment": "Great"},
        headers={"X-Access-Token": token},
    )
    assert res.status_code == 201
    assert res.json()["rating"] == 5


def test_feedback_missing_token_404(client, db_session):
    order_id, _ = _make_order(client, db_session, "fb-missing")
    _complete(db_session, order_id)
    res = client.post(f"/api/orders/{order_id}/feedback", json={"rating": 5, "comment": "x"})
    assert res.status_code == 404
    assert res.json()["detail"] == "Order not found"


def test_feedback_wrong_token_404(client, db_session):
    order_id, _ = _make_order(client, db_session, "fb-wrong")
    _complete(db_session, order_id)
    res = client.post(
        f"/api/orders/{order_id}/feedback",
        json={"rating": 5, "comment": "x"},
        headers={"X-Access-Token": "bad"},
    )
    assert res.status_code == 404


def test_feedback_other_orders_token_404(client, db_session):
    a_id, a_tok = _make_order(client, db_session, "fb-A")
    b_id, _ = _make_order(client, db_session, "fb-B")
    _complete(db_session, b_id)
    res = client.post(
        f"/api/orders/{b_id}/feedback",
        json={"rating": 1, "comment": "x"},
        headers={"X-Access-Token": a_tok},
    )
    assert res.status_code == 404
