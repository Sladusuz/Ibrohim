// Cloudflare Workers: express'ning body-parser'i iconv-lite sabab ishlamaydi. Biz src/body.js dan foydalanamiz.
const nope = () => { throw new Error("body-parser Workers'da o'chirilgan: src/body.js dan foydalaning"); };
module.exports = { json: nope, raw: nope, text: nope, urlencoded: nope };
