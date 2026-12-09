import { useEffect, useState } from "react";
import { api } from "../api/client";
import type { CartItem } from "./cart";
export type CheckoutQuote = {
  lines:{amount:number;deposit:number;packageFee:number}[];
  purchase: number;
  rental: number;
  deposit: number;
  packages: number;
  total: number;
  hash: string;
  discount:number;
  promotion:{MaKM:number;TenKM:string}|null;
};
export function useCheckoutQuote(items: CartItem[],maKM:number|null=null) {
  const key = JSON.stringify(
    items.map(
      ({
        maSP,
        loaiGiaoDich,
        soLuong,
        ngayBatDauThue,
        ngayKetThucThue,
        goiThue,
      }) => ({
        maSP,
        loaiGiaoDich,
        soLuong,
        ngayBatDauThue,
        ngayKetThucThue,
        goiThue,
      }),
    ),
  );
  const requestKey=key+'|'+String(maKM??'');
  const [result, setResult] = useState<{
    key: string;
    quote: CheckoutQuote | null;
    error: string;
  }>({ key: "", quote: null, error: "" });
  const [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    if (key !== "[]")
      api<CheckoutQuote>("/checkout/quote", {
        method: "POST",
        body: JSON.stringify({ items: JSON.parse(key),maKM }),
      })
        .then((quote) => {
          if (active) setResult({ key:requestKey, quote, error: "" });
        })
        .catch((e) => {
          if (active)
            setResult({
              key:requestKey,
              quote: null,
              error: e instanceof Error ? e.message : "Không tải được giá",
            });
        });
    return () => {
      active = false;
    };
  }, [key, requestKey,maKM,revision]);
  return {
    quote: result.key === requestKey ? result.quote : null,
    error: result.key === requestKey ? result.error : "",
    loading: result.key !== requestKey,
    reload: () => {
      setResult({ key: "", quote: null, error: "" });
      setRevision((v) => v + 1);
    },
  };
}
