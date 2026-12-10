export const returnValueByNumberFormat = (value) => {
    if(typeof(value) == 'number'){
        value = `${value}`
    }
    return new Intl.NumberFormat().format(value)
}

export const parseAmountInput = (value, previousAmount) => {
    const digits = value.replaceAll(",", "");
    if (!/^\d*$/.test(digits)) return previousAmount;
    const amount = Number(digits);
    return amount <= 2147483647 ? amount : previousAmount;
}

export const focusItem = (key) => {
    document.getElementById(key)?.focus()
}

export const getToday = () => {
    return new Date().toISOString().substring(0, 10);
}
